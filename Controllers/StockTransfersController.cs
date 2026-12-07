using System.Data;
using System.Security.Claims;
using InventorySystem.Backend.Data;
using InventorySystem.Backend.DTOs;
using InventorySystem.Backend.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace InventorySystem.Backend.Controllers;

[ApiController]
[Route("api/stock-transfers")]
[Authorize]
public sealed class StockTransfersController : ControllerBase
{
    private readonly InventoryDbContext _db;

    public StockTransfersController(InventoryDbContext db)
    {
        _db = db;
    }

    [HttpPost]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> CreateTransfer(
        [FromBody] CreateStockTransferRequest request,
        CancellationToken cancellationToken)
    {
        var userIdValue = User.FindFirstValue(ClaimTypes.NameIdentifier);
        var tenantIdValue = User.FindFirstValue("tenant_id");

        if (!Guid.TryParse(userIdValue, out var userId) ||
            !Guid.TryParse(tenantIdValue, out var tenantId))
        {
            return Unauthorized(new
            {
                message = "The authenticated user's identity or tenant is invalid."
            });
        }

        if (request.Quantity <= 0)
        {
            return BadRequest(new
            {
                message = "Quantity must be greater than zero."
            });
        }

        if (request.SourceWarehouseId == Guid.Empty ||
            request.DestinationWarehouseId == Guid.Empty)
        {
            return BadRequest(new
            {
                message = "Valid source and destination warehouse IDs are required."
            });
        }

        if (request.SourceWarehouseId == request.DestinationWarehouseId)
        {
            return BadRequest(new
            {
                message = "Source and destination warehouses must be different."
            });
        }

        await using var transaction =
            await _db.Database.BeginTransactionAsync(
                IsolationLevel.Serializable,
                cancellationToken);

        var product = await _db.Products.FirstOrDefaultAsync(
            p => p.Id == request.ProductId &&
                 p.TenantId == tenantId &&
                 p.IsActive,
            cancellationToken);

        if (product is null)
        {
            return NotFound(new
            {
                message = "Active product not found in your business."
            });
        }

        var sourceWarehouse = await _db.Warehouses.FirstOrDefaultAsync(
            w => w.Id == request.SourceWarehouseId &&
                 w.TenantId == tenantId &&
                 w.IsActive,
            cancellationToken);

        if (sourceWarehouse is null)
        {
            return NotFound(new
            {
                message = "Active source warehouse not found in your business."
            });
        }

        var destinationWarehouse = await _db.Warehouses.FirstOrDefaultAsync(
            w => w.Id == request.DestinationWarehouseId &&
                 w.TenantId == tenantId &&
                 w.IsActive,
            cancellationToken);

        if (destinationWarehouse is null)
        {
            return NotFound(new
            {
                message = "Active destination warehouse not found in your business."
            });
        }

        var sourceBalance = await _db.StockMovements
            .Where(m =>
                m.TenantId == tenantId &&
                m.ProductId == request.ProductId &&
                m.WarehouseId == request.SourceWarehouseId)
            .SumAsync(
                m => (decimal?)m.QuantityChange,
                cancellationToken) ?? 0m;

        if (sourceBalance < request.Quantity)
        {
            return Conflict(new
            {
                message = "Insufficient stock in source warehouse for this transfer.",
                sourceBalance,
                requestedQuantity = request.Quantity
            });
        }

        var destinationBalance = await _db.StockMovements
            .Where(m =>
                m.TenantId == tenantId &&
                m.ProductId == request.ProductId &&
                m.WarehouseId == request.DestinationWarehouseId)
            .SumAsync(
                m => (decimal?)m.QuantityChange,
                cancellationToken) ?? 0m;

        var now = DateTimeOffset.UtcNow;
        var reference = string.IsNullOrWhiteSpace(request.Reference)
            ? $"TRF-{now:yyyyMMddHHmmss}"
            : request.Reference.Trim();

        var note = string.IsNullOrWhiteSpace(request.Note)
            ? null
            : request.Note.Trim();

        var outboundMovement = new StockMovement
        {
            TenantId = tenantId,
            ProductId = product.Id,
            WarehouseId = sourceWarehouse.Id,
            QuantityChange = -request.Quantity,
            Type = "Transfer",
            Reference = reference,
            Note = note ?? $"Transferred out to warehouse {destinationWarehouse.Name} ({destinationWarehouse.Code})",
            CreatedByUserId = userId,
            CreatedAtUtc = now
        };

        var inboundMovement = new StockMovement
        {
            TenantId = tenantId,
            ProductId = product.Id,
            WarehouseId = destinationWarehouse.Id,
            QuantityChange = request.Quantity,
            Type = "Transfer",
            Reference = reference,
            Note = note ?? $"Transferred in from warehouse {sourceWarehouse.Name} ({sourceWarehouse.Code})",
            CreatedByUserId = userId,
            CreatedAtUtc = now
        };

        _db.StockMovements.AddRange(outboundMovement, inboundMovement);

        var actorEmail =
            User.FindFirstValue(ClaimTypes.Email)
            ?? User.Identity?.Name
            ?? "Unknown";

        _db.AuditEntries.Add(new AuditEntry
        {
            TenantId = tenantId,
            ActorUserId = userId,
            ActorEmail = actorEmail,
            Action = "StockTransferred",
            EntityName = "StockMovement",
            EntityId = $"{outboundMovement.Id},{inboundMovement.Id}",
            Details = $"Transferred {request.Quantity} of {product.Name} ({product.Sku}) from {sourceWarehouse.Name} ({sourceWarehouse.Code}) to {destinationWarehouse.Name} ({destinationWarehouse.Code}). Ref: {reference}.",
            CreatedAtUtc = now
        });

        await _db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return Ok(new
        {
            message = "Stock transfer completed successfully.",
            reference,
            productId = product.Id,
            productName = product.Name,
            quantity = request.Quantity,
            sourceWarehouseId = sourceWarehouse.Id,
            sourceWarehouseName = sourceWarehouse.Name,
            sourcePreviousBalance = sourceBalance,
            sourceNewBalance = sourceBalance - request.Quantity,
            destinationWarehouseId = destinationWarehouse.Id,
            destinationWarehouseName = destinationWarehouse.Name,
            destinationPreviousBalance = destinationBalance,
            destinationNewBalance = destinationBalance + request.Quantity,
            outboundMovementId = outboundMovement.Id,
            inboundMovementId = inboundMovement.Id,
            createdAtUtc = now
        });
    }
}
