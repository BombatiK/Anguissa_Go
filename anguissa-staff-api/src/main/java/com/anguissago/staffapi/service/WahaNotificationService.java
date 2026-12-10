package com.anguissago.staffapi.service;

import java.time.Duration;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.Map;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.client.RestTemplate;

@Service
public class WahaNotificationService {

    private static final DateTimeFormatter DISPLAY_FORMAT =
            DateTimeFormatter.ofPattern("dd/MM/yyyy 'à' HH:mm");
    private static final String SIGNATURE_EQUIPE = "#L'equipe Anguissa_Go";

    @Value("${waha.api.url:http://localhost:3000}")
    private String wahaApiUrl;

    @Value("${waha.session:default}")
    private String wahaSession;

    @Value("${waha.api.key:}")
    private String wahaApiKey;

    private final RestTemplate restTemplate;

    public WahaNotificationService() {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout((int) Duration.ofSeconds(5).toMillis());
        factory.setReadTimeout((int) Duration.ofSeconds(10).toMillis());
        this.restTemplate = new RestTemplate(factory);
    }

    public String normalizePhoneDigits(String rawPhone) {
        if (rawPhone == null || rawPhone.isBlank()) {
            return "";
        }
        String digits = rawPhone.replaceAll("[^0-9]", "");
        if (digits.isBlank() || "0".equals(digits)) {
            return "";
        }
        if (digits.length() == 9 && (digits.startsWith("6") || digits.startsWith("2"))) {
            return "237" + digits;
        }
        return digits;
    }

    public String formatCustomMessage(String titre, String corpsMessage) {
        String cleanBody = corpsMessage != null ? corpsMessage.trim() : "";
        String cleanTitle = titre != null ? titre.trim() : "";

        if (!cleanTitle.isEmpty() && !cleanBody.isEmpty()) {
            return "*" + cleanTitle + "*\n\n" + cleanBody + "\n\n" + SIGNATURE_EQUIPE;
        }
        if (!cleanTitle.isEmpty()) {
            return "*" + cleanTitle + "*\n\n" + SIGNATURE_EQUIPE;
        }
        return cleanBody + "\n\n" + SIGNATURE_EQUIPE;
    }

    public boolean sendCustomNotification(String telephone, String titre, String corpsMessage) {
        if (corpsMessage == null || corpsMessage.isBlank()) {
            System.err.println("WAHA : impossible d'envoyer une notification avec un message vide.");
            return false;
        }
        String formattedMessage = formatCustomMessage(titre, corpsMessage);
        return postTextMessage(telephone, formattedMessage);
    }

    public boolean sendWelcomeNotification(
            String telephone,
            String clientName,
            String profilOffre,
            LocalDateTime expiration) {
        String dateFormatted = expiration != null
                ? expiration.format(DISPLAY_FORMAT)
                : "";
        String offreLabel = (profilOffre != null && !profilOffre.isBlank())
                ? profilOffre.trim()
                : "Internet";
        String greetingName = formatGreetingName(clientName);

        String message = "Bonjour " + greetingName + ",\n"
                + "Bienvenue chez *Anguissa_Go* ! Votre abonnement (*" + offreLabel + "*) a bien été activé.\n"
                + "Date d'expiration : *" + dateFormatted + "*.\n\n"
                + "Merci pour votre confiance !\n\n"
                + SIGNATURE_EQUIPE;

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
        String offreLabel = (profilOffre != null && !profilOffre.isBlank())
                ? profilOffre.trim()
                : "Internet";
        String greetingName = formatGreetingName(clientName);

        String message = "Bonjour " + greetingName + ",\n"
                + "Votre abonnement *Anguissa_Go* (" + offreLabel + ") a bien été prolongé de *30 jours*.\n"
                + "Nouvelle date d'expiration : *" + dateFormatted + "*.\n\n"
                + "Merci pour votre confiance !\n\n"
                + SIGNATURE_EQUIPE;

        return postTextMessage(telephone, message);
    }

    private String formatGreetingName(String clientName) {
        if (clientName == null || clientName.isBlank()) {
            return "Cher client";
        }
        return "Mme/Mr " + clientName.trim();
    }

    @SuppressWarnings("null")
    private boolean postTextMessage(String telephone, String message) {
        String chatId = formatChatId(telephone);
        if (chatId == null) {
            System.err.println("WAHA : numéro de téléphone invalide ou manquant (" + telephone + ").");
            return false;
        }

        String rawBase = wahaApiUrl != null ? wahaApiUrl.trim() : "";
        if (rawBase.isEmpty()) {
            System.err.println("WAHA : URL de l'API non configurée (waha.api.url).");
            return false;
        }
        String base = rawBase.endsWith("/")
                ? rawBase.substring(0, rawBase.length() - 1)
                : rawBase;
        String endpoint = base + "/api/sendText";
        String session = (wahaSession != null && !wahaSession.isBlank())
                ? wahaSession.trim()
                : "default";

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        if (wahaApiKey != null && !wahaApiKey.isBlank()) {
            headers.set("X-Api-Key", wahaApiKey.trim());
        }

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("session", session);
        body.put("chatId", chatId);
        body.put("text", message);

        try {
            restTemplate.exchange(endpoint, HttpMethod.POST, new HttpEntity<>(body, headers), Map.class);
            return true;
        } catch (HttpStatusCodeException e) {
            System.err.println("WAHA : erreur HTTP " + e.getStatusCode() + " vers " + chatId
                    + " (" + endpoint + ") : " + e.getResponseBodyAsString());
            return false;
        } catch (Exception e) {
            System.err.println("WAHA : échec envoi message à " + chatId
                    + " (" + endpoint + ") : " + e.getMessage());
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