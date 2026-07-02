# Integración del cliente — Fase 2 (paywall / Pro)

Cómo el cliente LexiUp (PWA + iOS Capacitor) usa el proxy para monetizar. Ninguna de
estas piezas se compila en este repo; son la guía para el trabajo en Xcode / la PWA.

## Flujo de autenticación y compra

```
1. Arranque:      POST /v1/auth/device  (attestation)     -> JWT (tier: free)
2. Login Pro:     Sign in with Apple en la app
                  POST /v1/auth/apple    { identityToken } -> JWT anclado a apple:sub
3. Comprar:       StoreKitPlugin.purchase("pro.monthly")   -> signedTransaction (JWS)
                  POST /v1/purchases/verify { signedTransaction } (Bearer JWT)
                  -> { tier: "pro", token: <nuevo JWT con tier=pro> }
4. Usar Pro:      el cliente reemplaza su JWT por el nuevo; los endpoints de IA aplican
                  las cuotas del tier pro.
5. Restaurar:     StoreKitPlugin.restore() -> reenviar cada JWS a /v1/purchases/verify.
```

El servidor recibe **App Store Server Notifications V2** en `POST /v1/purchases/notifications`
(refunds/revocaciones/renovaciones) y ajusta el entitlement; el tier se recalcula en cada auth.

## Pasos en iOS (Xcode)

1. Copiar `docs/client/StoreKitPlugin.swift` a `ios/App/App/`.
2. Registrar el plugin (Capacitor): `.m` de registro o `CAPBridgedPlugin`.
3. Capacidad **In-App Purchase** + **Sign in with Apple** en el target.
4. Productos (auto-renewable subscription) en **App Store Connect** (`pro.monthly`, etc.).
5. Configurar la URL de Server Notifications V2 apuntando a `/v1/purchases/notifications`.

## Pasos en la PWA (paywall)

- Pantalla de paywall (gated por `tier`): beneficios Pro + botón "Suscribirse".
- En iOS, "Suscribirse" invoca el plugin; en web, Apple exige IAP nativo para bienes
  digitales, así que el paywall web solo informa (no cobra).
- Guardar el JWT devuelto y mandarlo como `Authorization: Bearer` en las llamadas de IA.

## Seguridad (recordatorios de la revisión)

- El estado Pro es **autoritativo en el servidor**; el cliente nunca decide su tier.
- `original_transaction_id` es UNIQUE: un recibo compartido devuelve `409`.
- Validar recibos/notificaciones con la firma de Apple (los verificadores actuales son STUB
  de dev — ver `Purchases/Verifiers.cs`, `TODO(prod)`).
