package com.anguissago.staffapi.controller;

import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.anguissago.staffapi.service.MikroTikService;
import com.anguissago.staffapi.service.WahaNotificationService;

@RestController
@RequestMapping("/api/mikrotik")
public class MikroTikController {

    @Autowired
    private MikroTikService mikroTikService;

    @Autowired
    private WahaNotificationService wahaNotificationService;

    public record SendTextRequest(
            String session,
            String chatId,
            String telephone,
            String titre,
            String text
    ) {}

    @GetMapping("/users")
    @PreAuthorize("hasAnyAuthority('ROLE_SUPER_ADMIN', 'ROLE_ADMIN')")
    public ResponseEntity<List<?>> getActiveUsers() {
        List<?> users = mikroTikService.getActiveHotspotUsers();
        return ResponseEntity.ok(users);
    }

    @PostMapping("/waha/sendText")
    @PreAuthorize("hasAnyAuthority('ROLE_SUPER_ADMIN', 'ROLE_ADMIN')")
    public ResponseEntity<?> sendWahaText(@RequestBody SendTextRequest request) {
        if (request == null || request.text() == null || request.text().isBlank()) {
            return ResponseEntity.ok(Map.of(
                    "success", false,
                    "message", "Le message ne peut pas être vide."
            ));
        }

        String rawTarget = (request.chatId() != null && !request.chatId().isBlank())
                ? request.chatId().replaceAll("@.*$", "")
                : request.telephone();

        String digits = wahaNotificationService.normalizePhoneDigits(rawTarget);
        if (digits.isBlank()) {
            return ResponseEntity.ok(Map.of(
                    "success", false,
                    "message", "Destinataire ou numéro de téléphone invalide."
            ));
        }

        try {
            boolean sent = wahaNotificationService.sendCustomNotification(
                    digits,
                    request.titre(),
                    request.text()
            );

            if (!sent) {
                return ResponseEntity.ok(Map.of(
                        "success", false,
                        "chatId", digits + "@c.us",
                        "message", "Le serveur WhatsApp (WAHA) est injoignable ou a refusé l'envoi."
                ));
            }

            return ResponseEntity.ok(Map.of(
                    "success", true,
                    "chatId", digits + "@c.us"
            ));
        } catch (Exception e) {
            return ResponseEntity.ok(Map.of(
                    "success", false,
                    "chatId", digits + "@c.us",
                    "message", "Erreur lors de la communication avec WAHA : " + e.getMessage()
            ));
        }
    }
}