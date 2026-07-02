namespace LexiUp.Proxy.Models;

/// <summary>Petición del cliente: solo parámetros tipados, nunca un prompt libre.</summary>
public sealed record ExampleRequest(string Verb, string? Kind);

public sealed record ExampleResponse(string Sentence);
