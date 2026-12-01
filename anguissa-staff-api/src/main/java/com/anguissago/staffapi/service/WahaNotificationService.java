package com.anguissago.staffapi.service;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.Map;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

@Service
public class WahaNotificationService {

    private static final DateTimeFormatter DISPLAY_FORMAT = DateTimeFormatter.ofPattern("dd/MM/yyyy 'à' HH:mm");

    @Value("${waha.api.url:http://localhost:3000}")
    private String wahaApiUrl;

    @Value("${waha.session:default}")
    private String wahaSession;

    @Value("${waha.api.key:}")
    private String wahaApiKey;

    private final RestTemplate restTemplate = new RestTemplate();

    public String normalizePhoneDigits(String rawPhone) {
        if (rawPhone == null || rawPhone.isBlank()) {
            return "";
        }
        String digits = rawPhone.replaceAll("[^0-9]", "");
        if (digits.isBlank()) {
            return "";
        }
        if (digits.length() == 9 && (digits.startsWith("6") || digits.startsWith("2"))) {
            return "237" + digits;
        }
        return digits;
    }

    public boolean sendWelcomeNotification(
            String telephone,
            String clientName,
            String profilOffre,
            LocalDateTime expiration) {
        String dateFormatted = expiration != null
                ? expiration.format(DISPLAY_FORMAT)
                : "";
        String offreLabel = (profilOffre != null && !profilOffre.isBlank()) ? profilOffre.trim() : "Internet";
        String greetingName = formatGreetingName(clientName);

        String message = "Bonjour " + greetingName + ",\n"
                + "Bienvenue chez *Anguissa_Go* ! Votre abonnement (*" + offreLabel + "*) a bien été activé.\n"
                + "Date d'expiration : *" + dateFormatted + "*.\n\n"
                + "Merci pour votre confiance !\n\n"
                + "#L'équipe_Anguissa_Go";

        return postTextMessage(telephone, message);
    }

    public boolean sendRenewalConfirmation(
            String telephone,
            String clientName,
            String profilOffre,
            LocalDateTime nouvelleExpiration) {
        String dateFormatted = nouvelleExpiration != null
                ? nouvelleExpiration.format(DISPLAY_FORMAT)
                : "";
        String offreLabel = (profilOffre != null && !profilOffre.isBlank()) ? profilOffre.trim() : "Internet";
        String greetingName = formatGreetingName(clientName);

        String message = "Bonjour " + greetingName + ",\n"
                + "Votre abonnement *Anguissa_Go* (" + offreLabel + ") a bien été prolongé de *30 jours*.\n"
                + "Nouvelle date d'expiration : *" + dateFormatted + "*.\n\n"
                + "Merci pour votre confiance !\n\n"
                + "#L'équipe_Anguissa_Go";

        return postTextMessage(telephone, message);
    }

    private String formatGreetingName(String clientName) {
        if (clientName == null || clientName.isBlank()) {
            return "Cher client";
        }
        return "Mme/Mr " + clientName.trim();
    }

    private boolean postTextMessage(String telephone, String message) {
        String chatId = formatChatId(telephone);
        if (chatId == null) {
            System.err.println("WAHA : numéro de téléphone invalide ou manquant (" + telephone + ").");
            return false;
        }

        String base = wahaApiUrl.endsWith("/")
                ? wahaApiUrl.substring(0, wahaApiUrl.length() - 1)
                : wahaApiUrl;
        String endpoint = base + "/api/sendText";

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        if (wahaApiKey != null && !wahaApiKey.isBlank()) {
            headers.set("X-Api-Key", wahaApiKey.trim());
        }

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("session", wahaSession);
        body.put("chatId", chatId);
        body.put("text", message);

        try {
            restTemplate.exchange(endpoint, HttpMethod.POST, new HttpEntity<>(body, headers), Map.class);
            return true;
        } catch (Exception e) {
            System.err.println("WAHA : échec envoi message à " + chatId + " : " + e.getMessage());
            return false;
        }
    }

    private String formatChatId(String rawPhone) {
        String digits = normalizePhoneDigits(rawPhone);
        if (digits.isBlank()) {
            return null;
        }
        return digits + "@c.us";
    }
}