using System.Collections.Concurrent;
using System.Net.WebSockets;
using System.Text.Json;

var builder = WebApplication.CreateBuilder(args);
builder.Logging.AddFilter("Microsoft.AspNetCore", LogLevel.Warning);
var app = builder.Build();
var rooms = new ConcurrentDictionary<Guid, Room>();

app.UseDefaultFiles();
app.UseStaticFiles();
app.UseWebSockets();

// Only signaling travels through this endpoint. Each receiver gets its own peer connection.
app.MapGet("/signal/{id:guid}/{role}", async (HttpContext ctx, Guid id, string role) =>
{
    var request = ctx.Request;
    if (!ctx.WebSockets.IsWebSocketRequest || role is not ("publish" or "watch"))
        return Results.BadRequest();
    if (request.Host.Host is not ("localhost" or "127.0.0.1" or "[::1]") ||
        request.Headers.Origin.ToString() != $"{request.Scheme}://{request.Host}")
        return Results.StatusCode(403);

    using var socket = await ctx.WebSockets.AcceptWebSocketAsync();
    var client = new Client(socket);
    var token = ctx.RequestAborted;
    var viewerId = Guid.NewGuid();
    if (role == "publish")
    {
        var room = new Room(client);
        if (!rooms.TryAdd(id, room))
            return Results.Empty;
        try
        {
            await client.Send(new { type = "ready" }, token);
            while (await client.Read(token) is { } msg)
            {
                if (msg.Type == "offer" && room.Viewers.TryGetValue(msg.Id, out var viewer))
                    await viewer.Send(new { type = "offer", sdp = msg.Sdp }, token);
            }
        }
        finally
        {
            rooms.TryRemove(id, out _);
            foreach (var viewer in room.Viewers.Values) viewer.Disconnect();
        }
    }
    else if (rooms.TryGetValue(id, out var active))
    {
        active.Viewers[viewerId] = client;
        try
        {
            if (rooms.GetValueOrDefault(id) != active) return Results.Empty;
            await active.Source.Send(new { type = "join", id = viewerId }, token);
            while (await client.Read(token) is { } msg)
            {
                if (msg.Type == "answer")
                    await active.Source.Send(new { type = "answer", id = viewerId, sdp = msg.Sdp }, token);
            }
        }
        finally
        {
            active.Viewers.TryRemove(viewerId, out _);
            await active.Source.Send(new { type = "leave", id = viewerId }, CancellationToken.None);
        }
    }
    await client.Close();
    return Results.Empty;
});
app.Run();

record Message(string Type, Guid Id, string? Sdp);

class Room(Client source)
{
    public Client Source { get; } = source;
    public ConcurrentDictionary<Guid, Client> Viewers { get; } = new();
}

class Client(WebSocket socket)
{
    private readonly SemaphoreSlim gate = new(1);
    private readonly byte[] buffer = new byte[65536];

    public async Task<Message?> Read(CancellationToken token)
    {
        try
        {
            int count = 0;
            while (count < buffer.Length)
            {
                var part = await socket.ReceiveAsync(buffer.AsMemory(count), token);
                if (part.MessageType != WebSocketMessageType.Text) break;
                count += part.Count;
                if (part.EndOfMessage)
                    return JsonSerializer.Deserialize<Message>(buffer.AsSpan(0, count), JsonSerializerOptions.Web);
            }
        }
        catch (Exception ex) when (ex is WebSocketException or OperationCanceledException or JsonException) { }
        return null;
    }

    public async Task Send(object message, CancellationToken token)
    {
        await gate.WaitAsync();
        try
        {
            if (socket.State == WebSocketState.Open)
                await socket.SendAsync(JsonSerializer.SerializeToUtf8Bytes(message), WebSocketMessageType.Text, true, token);
        }
        catch (Exception ex) when (ex is WebSocketException or OperationCanceledException or ObjectDisposedException) { }
        finally { gate.Release(); }
    }

    public void Disconnect() => socket.Abort();

    public async Task Close()
    {
        await gate.WaitAsync();
        try
        {
            if (socket.State is WebSocketState.Open or WebSocketState.CloseReceived)
                await socket.CloseOutputAsync(WebSocketCloseStatus.NormalClosure, "Closed", CancellationToken.None);
        }
        catch (WebSocketException) { }
        finally { gate.Release(); }
    }
}
