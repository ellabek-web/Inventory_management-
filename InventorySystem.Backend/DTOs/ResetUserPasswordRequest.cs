using System.ComponentModel.DataAnnotations;

namespace InventorySystem.Backend.DTOs;

public sealed class ResetUserPasswordRequest
{
    [Required]
    [StringLength(128, MinimumLength = 8)]
    public string NewPassword { get; set; } = string.Empty;
}
