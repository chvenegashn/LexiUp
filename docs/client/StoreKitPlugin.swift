// StoreKitPlugin.swift — SCAFFOLD (Fase 2)
// Plugin Capacitor para compras in-app con StoreKit 2. Va en el proyecto iOS de LexiUp
// (ios/App/App/). Requiere Xcode + productos configurados en App Store Connect + un
// dispositivo/sandbox para probar; NO se compila en este repo.
//
// Flujo: JS -> purchase(productId) -> StoreKit 2 -> devuelve el JWS firmado de la
// transacción -> JS lo envía a POST /v1/purchases/verify del proxy, que valida y otorga Pro.

import Foundation
import Capacitor
import StoreKit

@objc(StoreKitPlugin)
public class StoreKitPlugin: CAPPlugin {

    /// Compra un producto y devuelve el JWS firmado de la transacción para verificar en el servidor.
    @objc func purchase(_ call: CAPPluginCall) {
        guard let productId = call.getString("productId") else {
            call.reject("productId requerido"); return
        }
        Task {
            do {
                let products = try await Product.products(for: [productId])
                guard let product = products.first else { call.reject("producto no encontrado"); return }

                let result = try await product.purchase()
                switch result {
                case .success(let verification):
                    // NO confiar en el cliente: mandamos el JWS al servidor para que valide.
                    let jws = verification.jwsRepresentation
                    if case .verified(let transaction) = verification { await transaction.finish() }
                    call.resolve(["signedTransaction": jws])
                case .userCancelled:
                    call.reject("cancelado")
                case .pending:
                    call.reject("pendiente")
                @unknown default:
                    call.reject("desconocido")
                }
            } catch {
                call.reject("purchase_failed", nil, error)
            }
        }
    }

    /// Restaura compras: devuelve los JWS de los entitlements actuales para revalidar en el servidor.
    @objc func restore(_ call: CAPPluginCall) {
        Task {
            var jwsList: [String] = []
            for await result in Transaction.currentEntitlements {
                jwsList.append(result.jwsRepresentation)
            }
            call.resolve(["transactions": jwsList])
        }
    }
}
