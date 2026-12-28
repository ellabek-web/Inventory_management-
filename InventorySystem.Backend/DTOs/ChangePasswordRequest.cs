using System.ComponentModel.DataAnnotations;

namespace InventorySystem.Backend.DTOs;

public sealed class ChangePasswordRequest
{
    [Required]
    [MinLength(1)]
    public string CurrentPassword { get; set; } = string.Empty;

    [Required]
    [StringLength(100, MinimumLength = 12, ErrorMessage = "New password must be between 12 and 100 characters.")]
    public string NewPassword { get; set; } = string.Empty;
}
