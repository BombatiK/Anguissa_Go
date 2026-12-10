package com.anguissago.staffapi.service;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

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

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

@Service
public class MikroTikService {

    @Value("${mikrotik.host}")
    private String mikrotikHost;

    @Value("${mikrotik.user}")
    private String mikrotikUser;

    @Value("${mikrotik.password}")
    private String mikrotikPassword;

    private final RestTemplate restTemplate;
    private final HttpClient httpClient;
    private final ObjectMapper objectMapper;

    public MikroTikService() {
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5))
                .build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(this.httpClient);
        factory.setReadTimeout(Duration.ofSeconds(8));
        this.restTemplate = new RestTemplate(factory);
        this.objectMapper = new ObjectMapper();
    }

    public record MikrotikActionResult(
            boolean success,
            int statusCode,
            String mikrotikId,
            String responseBody
    ) {}

    public record MikrotikHotspotUser(
            String id,
            String name,
            String macAddress,
            String profile,
            String email,
            String comment,
            boolean disabled
    ) {}

    private String baseUrl() {
        if (mikrotikHost == null) {
            return "";
        }
        String clean = mikrotikHost.trim();
        return clean.endsWith("/") ? clean.substring(0, clean.length() - 1) : clean;
    }

    public List<MikrotikHotspotUser> getAllHotspotUsers() {
        String url = baseUrl() + "/rest/ip/hotspot/user";

        try {
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(10))
                    .header("Authorization", basicAuthHeader())
                    .header("Accept", "application/json")
                    .GET()
                    .build();

            HttpResponse<String> response = httpClient.send(
                    request,
                    HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8)
            );

            int status = response.statusCode();
            String body = response.body() != null ? response.body() : "";
            if (status < 200 || status >= 300) {
                throw new RuntimeException("HTTP " + status + " sur " + url + " : " + body);
            }

            return parseHotspotUsersBody(body);
        } catch (Exception e) {
            throw new RuntimeException("Erreur de récupération des utilisateurs Hotspot MikroTik : " + e.getMessage(), e);
        }
    }

    List<MikrotikHotspotUser> parseHotspotUsersBody(String body) throws IOException {
        if (body == null || body.isBlank()) {
            throw new IllegalArgumentException("Réponse MikroTik vide.");
        }

        JsonNode root = objectMapper.readTree(body);
        List<MikrotikHotspotUser> users = new ArrayList<>();
        if (root.isArray()) {
            for (JsonNode item : root) {
                users.add(parseHotspotUserNode(item));
            }
        } else if (root.isObject()) {
            users.add(parseHotspotUserNode(root));
        } else {
            throw new IllegalArgumentException("Format de réponse MikroTik inattendu.");
        }
        return users;
    }

    private MikrotikHotspotUser parseHotspotUserNode(JsonNode node) {
        if (node == null || !node.isObject()) {
            throw new IllegalArgumentException("Entrée utilisateur MikroTik invalide.");
        }
        MikrotikHotspotUser user = mapHotspotUserNode(node);
        if (user.id() == null && user.name() == null && user.macAddress() == null) {
            throw new IllegalArgumentException("Utilisateur MikroTik sans identifiant.");
        }
        return user;
    }

    private MikrotikHotspotUser mapHotspotUserNode(JsonNode node) {
        String id = textOrNull(node, ".id");
        String name = textOrNull(node, "name");
        String macAddress = textOrNull(node, "mac-address");
        if (macAddress == null && isMacAddress(name)) {
            macAddress = name.toUpperCase();
        } else if (macAddress != null) {
            macAddress = macAddress.toUpperCase();
        }
        String profile = textOrNull(node, "profile");
        String email = textOrNull(node, "email");
        String comment = textOrNull(node, "comment");
        boolean disabled = parseBooleanNode(node.get("disabled"));

        return new MikrotikHotspotUser(id, name, macAddress, profile, email, comment, disabled);
    }

    private boolean isMacAddress(String value) {
        if (value == null) {
            return false;
        }
        return value.trim().matches("^([0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}$");
    }

    private String textOrNull(JsonNode node, String field) {
        if (node == null || !node.has(field) || node.get(field).isNull()) {
            return null;
        }
        String val = node.get(field).asText("").trim();
        return val.isEmpty() ? null : val;
    }

    private boolean parseBooleanNode(JsonNode disabledNode) {
        if (disabledNode == null || disabledNode.isNull()) {
            return false;
        }
        if (disabledNode.isBoolean()) {
            return disabledNode.asBoolean();
        }
        String text = disabledNode.asText("").trim().toLowerCase();
        return "true".equals(text) || "yes".equals(text) || "1".equals(text);
    }

    public List<String> getHotspotUserProfiles() {
        String url = baseUrl() + "/rest/ip/hotspot/user/profile";

        try {
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(8))
                    .header("Authorization", basicAuthHeader())
                    .header("Accept", "application/json")
                    .GET()
                    .build();

            HttpResponse<String> response = httpClient.send(
                    request,
                    HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8)
            );

            int status = response.statusCode();
            String body = response.body() != null ? response.body() : "";
            if (status < 200 || status >= 300) {
                throw new RuntimeException("HTTP " + status + " sur " + url + " : " + body);
            }

            if (body.isBlank()) {
                return List.of();
            }

            JsonNode root = objectMapper.readTree(body);
            Set<String> profiles = new LinkedHashSet<>();

            if (root.isArray()) {
                for (JsonNode item : root) {
                    if (item.has("name") && !item.get("name").isNull()) {
                        String profileName = item.get("name").asText("").trim();
                        if (!profileName.isEmpty()) {
                            profiles.add(profileName);
                        }
                    }
                }
            } else if (root.isObject() && root.has("name") && !root.get("name").isNull()) {
                String profileName = root.get("name").asText("").trim();
                if (!profileName.isEmpty()) {
                    profiles.add(profileName);
                }
            }

            List<String> sorted = new ArrayList<>(profiles);
            sorted.sort(Comparator.comparing(String::toLowerCase));
            return sorted;
        } catch (Exception e) {
            throw new RuntimeException("Erreur de récupération des profils Hotspot MikroTik : " + e.getMessage(), e);
        }
    }

    public MikrotikActionResult createHotspotUserByMac(
            String macAddress,
            String profile,
            String comment,
            String email,
            String server) {

        if (macAddress == null || macAddress.isBlank()) {
            return new MikrotikActionResult(false, 400, null, "Adresse MAC manquante pour créer l'utilisateur MikroTik.");
        }

        String cleanMac = macAddress.trim().toUpperCase();
        String safeProfile = (profile == null || profile.isBlank()) ? "default" : profile.trim();
        String safeComment = comment == null ? "" : comment;
        String safeEmail = email == null ? "" : email;

        String url = baseUrl() + "/rest/ip/hotspot/user";

        try {
            Map<String, Object> payloadMap = new LinkedHashMap<>();
            payloadMap.put("name", cleanMac);
            payloadMap.put("mac-address", cleanMac);
            payloadMap.put("profile", safeProfile);
            payloadMap.put("comment", safeComment);
            if (!safeEmail.isBlank()) {
                payloadMap.put("email", safeEmail);
            }
            if (server != null && !server.isBlank()) {
                payloadMap.put("server", server.trim());
            }
            payloadMap.put("disabled", "false");

            String jsonPayload = objectMapper.writeValueAsString(payloadMap);

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(8))
                    .header("Authorization", basicAuthHeader())
                    .header("Content-Type", "application/json")
                    .header("Accept", "application/json")
                    .method("PUT", HttpRequest.BodyPublishers.ofString(jsonPayload, StandardCharsets.UTF_8))
                    .build();

            HttpResponse<String> response = httpClient.send(
                    request,
                    HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8)
            );

            int status = response.statusCode();
            String body = response.body() != null ? response.body() : "";
            boolean ok = status >= 200 && status < 300;

            if (!ok) {
                System.err.println("MikroTik PUT /rest/ip/hotspot/user échoué (HTTP " + status + ") payload=" + jsonPayload + " response=" + body);
                return new MikrotikActionResult(false, status, null, body);
            }

            String extractedId = extractMikrotikIdFromResponse(body);
            if (extractedId == null || extractedId.isBlank()) {
                extractedId = findHotspotUserIdByMac(cleanMac);
            }

            return new MikrotikActionResult(true, status, extractedId, body);
        } catch (Exception e) {
            return new MikrotikActionResult(false, 500, null, e.getMessage());
        }
    }

    private String extractMikrotikIdFromResponse(String body) {
        if (body == null || body.isBlank()) {
            return null;
        }
        try {
            JsonNode node = objectMapper.readTree(body);
            if (node.isObject() && node.has(".id")) {
                String id = node.get(".id").asText("").trim();
                return id.isEmpty() ? null : id;
            }
            if (node.isArray() && !node.isEmpty() && node.get(0).has(".id")) {
                String id = node.get(0).get(".id").asText("").trim();
                return id.isEmpty() ? null : id;
            }
        } catch (Exception ignored) {
        }
        return null;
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

    public MikrotikActionResult renewHotspotUserFullReset(String mikrotikId, String macAddress, String newComment) {
        return renewHotspotUserFullReset(mikrotikId, macAddress, null, newComment);
    }

    public MikrotikActionResult renewHotspotUserFullReset(
            String mikrotikId,
            String macAddress,
            String profile,
            String newComment) {

        String resolvedId = (mikrotikId != null && !mikrotikId.isBlank())
                ? mikrotikId.trim()
                : findHotspotUserIdByMac(macAddress);

        if (resolvedId == null || resolvedId.isBlank()) {
            return new MikrotikActionResult(false, 404, null, "Utilisateur Hotspot introuvable sur MikroTik.");
        }

        if (profile != null && !profile.isBlank()) {
            MikrotikActionResult profileResult = updateHotspotUserProfileById(resolvedId, profile.trim());
            if (!profileResult.success()) {
                return profileResult;
            }
        }

        MikrotikActionResult commentResult = updateHotspotUserCommentById(resolvedId, newComment);
        if (!commentResult.success()) {
            return commentResult;
        }

        MikrotikActionResult enableResult = patchDisabledByMikrotikId(resolvedId, false, null);
        if (!enableResult.success()) {
            return enableResult;
        }

        removeHotspotHostByMac(macAddress);
        refreshActiveSessionByMac(macAddress);

        return new MikrotikActionResult(true, enableResult.statusCode(), resolvedId, enableResult.responseBody());
    }

    public MikrotikActionResult reactivateAndUpdateComment(String mikrotikId, String macAddress, String newComment) {
        return renewHotspotUserFullReset(mikrotikId, macAddress, newComment);
    }

    public MikrotikActionResult updateHotspotUserComment(String mikrotikId, String macAddress, String newComment) {
        String resolvedId = (mikrotikId != null && !mikrotikId.isBlank())
                ? mikrotikId.trim()
                : findHotspotUserIdByMac(macAddress);

        if (resolvedId == null || resolvedId.isBlank()) {
            return new MikrotikActionResult(false, 404, null, "Utilisateur Hotspot introuvable sur MikroTik.");
        }

        return updateHotspotUserCommentById(resolvedId, newComment);
    }

    private MikrotikActionResult updateHotspotUserProfileById(String resolvedId, String profile) {
        String url = baseUrl() + "/rest/ip/hotspot/user/" + resolvedId;

        try {
            String jsonPayload = objectMapper.writeValueAsString(Map.of("profile", profile));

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

    private MikrotikActionResult updateHotspotUserCommentById(String resolvedId, String newComment) {
        String safeComment = newComment == null ? "" : newComment;
        String url = baseUrl() + "/rest/ip/hotspot/user/" + resolvedId;

        try {
            String jsonPayload = objectMapper.writeValueAsString(Map.of("comment", safeComment));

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

        try {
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
                    Object nameObj = map.get("name");
                    boolean macMatches = macObj != null && macObj.toString().trim().equalsIgnoreCase(targetMac);
                    boolean nameMatches = nameObj != null && nameObj.toString().trim().equalsIgnoreCase(targetMac);
                    if (macMatches || nameMatches) {
                        Object idObj = map.get(".id");
                        if (idObj != null) {
                            return idObj.toString().trim();
                        }
                    }
                }
            }
        } catch (Exception e) {
            System.err.println("MikroTik : impossible de rechercher l'utilisateur pour " + targetMac + " : " + e.getMessage());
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