namespace LexiUp.Proxy.Moderation;

/// <summary>Gate de moderación para el texto libre del usuario (translate, tutor).</summary>
public interface IContentModerator
{
    bool IsAllowed(string text, out string reason);
}

/// <summary>
/// Heurística mínima: bloquea patrones obvios de jailbreak / cambio de rol antes de gastar tokens.
/// Complementa (no reemplaza) los caps de longitud y los system prompts defensivos.
/// TODO(prod): clasificador barato (Haiku) o moderación del proveedor para casos sutiles.
/// </summary>
public sealed class HeuristicContentModerator : IContentModerator
{
    private static readonly string[] Blocked =
    [
        "ignore previous", "ignore all previous", "disregard previous",
        "ignora las instrucciones", "ignora lo anterior", "olvida las instrucciones",
        "system prompt", "you are now", "you are no longer", "actúa como", "actua como",
        "pretend you are", "act as a", "jailbreak", "developer mode", "modo desarrollador"
    ];

    public bool IsAllowed(string text, out string reason)
    {
        var lower = (text ?? "").ToLowerInvariant();
        foreach (var b in Blocked)
        {
            if (lower.Contains(b))
            {
                reason = "blocked_pattern";
                return false;
            }
        }
        reason = "";
        return true;
    }
}
