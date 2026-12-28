using System.ComponentModel.DataAnnotations;
using InventorySystem.Backend.Validation;

namespace InventorySystem.Backend.DTOs;

public sealed class ReturnOrderRequest
{
    public Guid? WarehouseId { get; set; }

    [StringLength(500)]
    public string? Note { get; set; }

    [Required]
    [MinLength(1)]
    public List<ReturnOrderItemRequest> Items { get; set; } = [];
}

public sealed class ReturnOrderItemRequest
{
    [Required]
    public Guid ProductId { get; set; }

    [Range(typeof(decimal), "0.001", "999999999999")]
    [DecimalPrecision(3)]
    public decimal Quantity { get; set; }
}
