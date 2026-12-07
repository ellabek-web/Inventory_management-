using InventorySystem.Backend.Data;
using Microsoft.AspNetCore.Mvc;

namespace InventorySystem.Backend.Controllers;

[ApiController]
[Route("api/health")]
public sealed class HealthController : ControllerBase
{
    private readonly InventoryDbContext _db;

    public HealthController(InventoryDbContext db)
    {
        _db = db;
    }

    [HttpGet]
    public async Task<IActionResult> Get(CancellationToken cancellationToken)
    {
        bool dbConnected;
        try
        {
            dbConnected = await _db.Database.CanConnectAsync(cancellationToken);
        }
        catch
        {
            dbConnected = false;
        }

        var payload = new
        {
            status = dbConnected ? "healthy" : "degraded",
            service = "InventorySystem.Backend",
            database = dbConnected ? "connected" : "unreachable",
            utcTime = DateTimeOffset.UtcNow
        };

        return dbConnected
            ? Ok(payload)
            : StatusCode(StatusCodes.Status503ServiceUnavailable, payload);
    }
}
