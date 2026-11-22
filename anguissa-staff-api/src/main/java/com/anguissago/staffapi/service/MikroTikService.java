package com.anguissago.staffapi.service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;
import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.util.UriComponentsBuilder;

@Service
public class MikroTikService {

    @Value("${mikrotik.host}")
    private String mikrotikHost; // ex: http://10.255.247.2

    @Value("${mikrotik.user}")
    private String mikrotikUser;

    @Value("${mikrotik.password}")
    private String mikrotikPassword;

    private final RestTemplate restTemplate;
    private final HttpClient httpClient;

    public MikroTikService() {
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5))
                .build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(this.httpClient);
        factory.setReadTimeout(Duration.ofSeconds(8));
        this.restTemplate = new RestTemplate(factory);
    }

    public record MikrotikActionResult(
            boolean success,
            int statusCode,
            String mikrotikId,
            String responseBody
    ) {}

    private String baseUrl() {
        if (mikrotikHost == null) {
            return "";
        }
        String clean = mikrotikHost.trim();
        return clean.endsWith("/") ? clean.substring(0, clean.length() - 1) : clean;
    }

    public List<?> getActiveHotspotUsers() {
        URI uri = UriComponentsBuilder.fromUriString(baseUrl() + "/rest/ip/hotspot/active")
                .build()
                .toUri();

        try {
            ResponseEntity<List> response = restTemplate.exchange(
                    uri,
                    HttpMethod.GET,
                    new HttpEntity<>(createAuthHeaders()),
                    List.class
            );
            return response.getBody();
        } catch (Exception e) {
            throw new RuntimeException("Erreur de connexion au routeur MikroTik : " + e.getMessage(), e);
        }
    }

    public MikrotikActionResult patchDisabledByMikrotikId(String mikrotikId, boolean disabled) {
        return patchDisabledByMikrotikId(mikrotikId, disabled, null);
    }

    public MikrotikActionResult patchDisabledByMikrotikId(String mikrotikId, boolean disabled, String macAddress) {
        if (mikrotikId == null || mikrotikId.isBlank()) {
            return new MikrotikActionResult(false, 400, null, "ID MikroTik manquant.");
        }

        String cleanId = mikrotikId.trim();
        String url = baseUrl() + "/rest/ip/hotspot/user/" + cleanId;
        String jsonPayload = "{\"disabled\":\"" + (disabled ? "true" : "false") + "\"}";

        try {
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(8))
                    .header("Authorization", basicAuthHeader())
                    .header("Content-Type", "application/json")
                    .header("Accept", "application/json")
                    .method("PATCH", HttpRequest.BodyPublishers.ofString(jsonPayload, StandardCharsets.UTF_8))
                    .build();

            HttpResponse<String> response = httpClient.send(
                    request,
                    HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8)
            );

            int status = response.statusCode();
            String body = response.body() != null ? response.body() : "";
            boolean ok = status >= 200 && status < 300;

            if (ok && disabled && macAddress != null && !macAddress.isBlank()) {
                disconnectActiveSessionByMac(macAddress);
            }

            return new MikrotikActionResult(ok, status, cleanId, body);
        } catch (Exception e) {
            return new MikrotikActionResult(false, 500, cleanId, e.getMessage());
        }
    }

    public MikrotikActionResult activateByMikrotikId(String mikrotikId) {
        return patchDisabledByMikrotikId(mikrotikId, false, null);
    }

    public MikrotikActionResult deactivateByMikrotikId(String mikrotikId, String macAddress) {
        return patchDisabledByMikrotikId(mikrotikId, true, macAddress);
    }

    /**
     * Renouvellement complet sur MikroTik :
     * 1. Change le commentaire + active le user (disabled="false")
     * 2. Supprime le user de la table host (/rest/ip/hotspot/host)
     * 3. Réinitialise la session active (/rest/ip/hotspot/active)
     */
    public MikrotikActionResult renewHotspotUserFullReset(String mikrotikId, String macAddress, String newComment) {
        String resolvedId = (mikrotikId != null && !mikrotikId.isBlank())
                ? mikrotikId.trim()
                : findHotspotUserIdByMac(macAddress);

        if (resolvedId == null || resolvedId.isBlank()) {
            return new MikrotikActionResult(false, 404, null, "Utilisateur Hotspot introuvable sur MikroTik.");
        }

        // 1. Change le commentaire
        MikrotikActionResult commentResult = updateHotspotUserCommentById(resolvedId, newComment);
        if (!commentResult.success()) {
            return commentResult;
        }

        // 2. Active le user (disabled=false)
        MikrotikActionResult enableResult = patchDisabledByMikrotikId(resolvedId, false, null);
        if (!enableResult.success()) {
            return enableResult;
        }

        // 3. Supprime le user de la table host
        removeHotspotHostByMac(macAddress);

        // 4. Réinitialise la session active
        refreshActiveSessionByMac(macAddress);

        return new MikrotikActionResult(true, enableResult.statusCode(), resolvedId, enableResult.responseBody());
    }

    /**
     * Réactive l'utilisateur Hotspot (disabled="false") et met à jour son champ "comment"
     * lors d'un renouvellement d'abonnement.
     */
    public MikrotikActionResult reactivateAndUpdateComment(String mikrotikId, String macAddress, String newComment) {
        return renewHotspotUserFullReset(mikrotikId, macAddress, newComment);
    }

    /**
     * Met à jour le champ "comment" de l'utilisateur Hotspot sur MikroTik
     * (par mikrotikId si disponible, sinon par recherche sur mac-address).
     */
    public MikrotikActionResult updateHotspotUserComment(String mikrotikId, String macAddress, String newComment) {
        String resolvedId = (mikrotikId != null && !mikrotikId.isBlank())
                ? mikrotikId.trim()
                : findHotspotUserIdByMac(macAddress);

        if (resolvedId == null || resolvedId.isBlank()) {
            return new MikrotikActionResult(false, 404, null, "Utilisateur Hotspot introuvable sur MikroTik.");
        }

        return updateHotspotUserCommentById(resolvedId, newComment);
    }

    private MikrotikActionResult updateHotspotUserCommentById(String resolvedId, String newComment) {
        String safeComment = newComment == null ? "" : newComment.replace("\"", "\\\"");
        String url = baseUrl() + "/rest/ip/hotspot/user/" + resolvedId;
        String jsonPayload = "{\"comment\":\"" + safeComment + "\"}";

        try {
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(8))
                    .header("Authorization", basicAuthHeader())
                    .header("Content-Type", "application/json")
                    .header("Accept", "application/json")
                    .method("PATCH", HttpRequest.BodyPublishers.ofString(jsonPayload, StandardCharsets.UTF_8))
                    .build();

            HttpResponse<String> response = httpClient.send(
                    request,
                    HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8)
            );

            int status = response.statusCode();
            String body = response.body() != null ? response.body() : "";
            boolean ok = status >= 200 && status < 300;

            return new MikrotikActionResult(ok, status, resolvedId, body);
        } catch (Exception e) {
            return new MikrotikActionResult(false, 500, resolvedId, e.getMessage());
        }
    }

    /**
     * Supprime l'entrée correspondant à l'adresse MAC dans la table /ip/hotspot/host.
     */
    public void removeHotspotHostByMac(String macAddress) {
        if (macAddress == null || macAddress.isBlank()) {
            return;
        }

        String targetMac = macAddress.trim().toUpperCase();
        URI hostUri = UriComponentsBuilder.fromUriString(baseUrl() + "/rest/ip/hotspot/host")
                .build()
                .toUri();

        try {
            HttpHeaders headers = createAuthHeaders();
            ResponseEntity<List> response = restTemplate.exchange(
                    hostUri,
                    HttpMethod.GET,
                    new HttpEntity<>(headers),
                    List.class
            );

            List<?> hosts = response.getBody();
            if (hosts == null || hosts.isEmpty()) {
                return;
            }

            for (Object item : hosts) {
                if (item instanceof Map<?, ?> host) {
                    Object macObj = host.get("mac-address");
                    Object hostIdObj = host.get(".id");
                    if (macObj != null && hostIdObj != null
                            && macObj.toString().trim().equalsIgnoreCase(targetMac)) {
                        String hostId = hostIdObj.toString().trim();
                        URI deleteUri = UriComponentsBuilder
                                .fromUriString(baseUrl() + "/rest/ip/hotspot/host/{id}")
                                .buildAndExpand(hostId)
                                .encode()
                                .toUri();
                        restTemplate.exchange(deleteUri, HttpMethod.DELETE, new HttpEntity<>(headers), Void.class);
                    }
                }
            }
        } catch (Exception e) {
            System.err.println("MikroTik : impossible de supprimer l'entrée host pour " + targetMac + " : " + e.getMessage());
        }
    }

    /**
     * Actualise / réinitialise la session active sur MikroTik pour forcer la prise en compte du nouveau commentaire.
     */
    public void refreshActiveSessionByMac(String macAddress) {
        disconnectActiveSessionByMac(macAddress);
    }

    private String findHotspotUserIdByMac(String macAddress) {
        if (macAddress == null || macAddress.isBlank()) {
            return null;
        }
        String targetMac = macAddress.trim().toUpperCase();
        URI listUri = UriComponentsBuilder.fromUriString(baseUrl() + "/rest/ip/hotspot/user")
                .build()
                .toUri();

        ResponseEntity<List> searchResponse = restTemplate.exchange(
                listUri,
                HttpMethod.GET,
                new HttpEntity<>(createAuthHeaders()),
                List.class
        );

        List<?> users = searchResponse.getBody();
        if (users == null) {
            return null;
        }

        for (Object item : users) {
            if (item instanceof Map<?, ?> map) {
                Object macObj = map.get("mac-address");
                if (macObj != null && macObj.toString().trim().equalsIgnoreCase(targetMac)) {
                    Object idObj = map.get(".id");
                    if (idObj != null) {
                        return idObj.toString().trim();
                    }
                }
            }
        }
        return null;
    }

    public boolean disableHotspotUserByMac(String macAddress) {
        boolean updated = setHotspotUserEnabledByMac(macAddress, false);
        if (updated) {
            disconnectActiveSessionByMac(macAddress);
        }
        return updated;
    }

    public boolean enableHotspotUserByMac(String macAddress) {
        return setHotspotUserEnabledByMac(macAddress, true);
    }

    public boolean setHotspotUserEnabledByMac(String macAddress, boolean enabled) {
        if (macAddress == null || macAddress.isBlank()) {
            System.err.println("MikroTik : adresse MAC manquante pour le client.");
            return false;
        }

        String targetMac = macAddress.trim().toUpperCase();
        URI listUri = UriComponentsBuilder.fromUriString(baseUrl() + "/rest/ip/hotspot/user")
                .build()
                .toUri();

        try {
            ResponseEntity<List> searchResponse = restTemplate.exchange(
                    listUri,
                    HttpMethod.GET,
                    new HttpEntity<>(createAuthHeaders()),
                    List.class
            );

            List<?> users = searchResponse.getBody();
            if (users == null || users.isEmpty()) {
                System.err.println("MikroTik : aucun utilisateur hotspot trouvé sur le routeur.");
                return false;
            }

            String userId = null;
            for (Object item : users) {
                if (item instanceof Map<?, ?> map) {
                    Object macObj = map.get("mac-address");
                    if (macObj != null && macObj.toString().trim().equalsIgnoreCase(targetMac)) {
                        Object idObj = map.get(".id");
                        if (idObj != null) {
                            userId = idObj.toString().trim();
                        }
                        break;
                    }
                }
            }

            if (userId == null || userId.isBlank()) {
                System.err.println("MikroTik : utilisateur introuvable avec la MAC " + targetMac);
                return false;
            }

            MikrotikActionResult result = patchDisabledByMikrotikId(userId, !enabled, enabled ? null : targetMac);
            return result.success();
        } catch (Exception e) {
            throw new RuntimeException(
                    "Erreur MikroTik (" + targetMac + ", enabled=" + enabled + ") : " + e.getMessage(),
                    e
            );
        }
    }

    private void disconnectActiveSessionByMac(String macAddress) {
        if (macAddress == null || macAddress.isBlank()) {
            return;
        }

        String targetMac = macAddress.trim().toUpperCase();
        URI activeUri = UriComponentsBuilder.fromUriString(baseUrl() + "/rest/ip/hotspot/active")
                .build()
                .toUri();

        try {
            HttpHeaders headers = createAuthHeaders();
            ResponseEntity<List> response = restTemplate.exchange(
                    activeUri,
                    HttpMethod.GET,
                    new HttpEntity<>(headers),
                    List.class
            );

            List<?> sessions = response.getBody();
            if (sessions == null || sessions.isEmpty()) {
                return;
            }

            for (Object item : sessions) {
                if (item instanceof Map<?, ?> session) {
                    Object macObj = session.get("mac-address");
                    Object sessionIdObj = session.get(".id");
                    if (macObj != null && sessionIdObj != null
                            && macObj.toString().trim().equalsIgnoreCase(targetMac)) {
                        String sessionId = sessionIdObj.toString().trim();
                        URI deleteUri = UriComponentsBuilder
                                .fromUriString(baseUrl() + "/rest/ip/hotspot/active/{id}")
                                .buildAndExpand(sessionId)
                                .encode()
                                .toUri();
                        restTemplate.exchange(deleteUri, HttpMethod.DELETE, new HttpEntity<>(headers), Void.class);
                    }
                }
            }
        } catch (Exception e) {
            System.err.println("MikroTik : impossible de couper la session active pour " + targetMac + " : " + e.getMessage());
        }
    }

    private String basicAuthHeader() {
        String auth = mikrotikUser + ":" + mikrotikPassword;
        String encoded = Base64.getEncoder().encodeToString(auth.getBytes(StandardCharsets.UTF_8));
        return "Basic " + encoded;
    }

    private HttpHeaders createAuthHeaders() {
        HttpHeaders headers = new HttpHeaders();
        headers.set("Authorization", basicAuthHeader());
        headers.setAccept(List.of(MediaType.APPLICATION_JSON));
        return headers;
    }
}