using System.ComponentModel.DataAnnotations;
using InventorySystem.Backend.Validation;

namespace InventorySystem.Backend.DTOs;

public sealed class CreateSaleRequest
{
    [Required]
    public Guid WarehouseId { get; set; }

    [Required]
    [StringLength(100, MinimumLength = 1)]
    public string Reference { get; set; } = string.Empty;

    [StringLength(200)]
    public string? CustomerName { get; set; }

    [StringLength(30)]
    public string? CustomerPhone { get; set; }

    [Required]
    [MinLength(1)]
    public List<CreateSaleItemRequest> Items { get; set; } = new();
}

public sealed class CreateSaleItemRequest
{
    [Required]
    public Guid ProductId { get; set; }

    [Range(typeof(decimal), "0.001", "999999999999")]
    [DecimalPrecision(3)]
    public decimal Quantity { get; set; }

    [Range(typeof(decimal), "0", "999999999999")]
    [DecimalPrecision(2)]
    public decimal UnitPrice { get; set; }
}
