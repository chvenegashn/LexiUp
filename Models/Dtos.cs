namespace LexiUp.Proxy.Models;

// --- Auth ---
public sealed record DeviceAuthRequest(string Platform, string AttestationToken);
public sealed record DeviceAuthResponse(string Token, string Tier);
public sealed record AppleAuthRequest(string IdentityToken);

// --- Compras (Fase 2) ---
public sealed record VerifyPurchaseRequest(string SignedTransaction);
public sealed record PurchaseResponse(string Tier, string Token);
public sealed record AppleNotificationRequest(string SignedPayload);

// --- Features de IA (parámetros tipados, nunca prompt libre) ---
public sealed record ExampleRequest(string Verb, string? Kind);
public sealed record VocabRequest(string Level, int Count);
public sealed record PhraseRequest(string Category);
public sealed record TranslateRequest(string Text);

/// <summary>Respuesta cruda de texto para vocab/phrase (JSON generado) y translate.</summary>
public sealed record TextResponse(string Text);

// --- Tutor (SSE) ---
public sealed record TutorTurn(string Role, string Content);
public sealed record TutorRequest(TutorTurn[] Turns);
