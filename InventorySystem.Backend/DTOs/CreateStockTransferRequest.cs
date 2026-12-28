using System.ComponentModel.DataAnnotations;
using InventorySystem.Backend.Validation;

namespace InventorySystem.Backend.DTOs;

public sealed class CreateStockTransferRequest
{
    [Required]
    public Guid ProductId { get; set; }

    [Required]
    public Guid SourceWarehouseId { get; set; }

    [Required]
    public Guid DestinationWarehouseId { get; set; }

    [Range(typeof(decimal), "0.001", "999999999999")]
    [DecimalPrecision(3)]
    public decimal Quantity { get; set; }

    [StringLength(100)]
    public string? Reference { get; set; }

    [StringLength(500)]
    public string? Note { get; set; }
}
