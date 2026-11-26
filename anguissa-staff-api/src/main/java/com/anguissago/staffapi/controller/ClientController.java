package com.anguissago.staffapi.controller;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.anguissago.staffapi.models.AbonnementEntity;
import com.anguissago.staffapi.models.ClientEntity;
import com.anguissago.staffapi.repository.AbonnementRepository;
import com.anguissago.staffapi.repository.ClientRepository;
import com.anguissago.staffapi.service.MikroTikService;
import com.anguissago.staffapi.service.MikroTikService.MikrotikActionResult;
import com.anguissago.staffapi.service.WahaNotificationService;

@RestController
@RequestMapping("/api/clients")
@CrossOrigin(origins = "*", maxAge = 3600)
public class ClientController {

    private static final DateTimeFormatter COMMENT_DATE_FORMAT =
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    private static final List<String> DEFAULT_PROFILES =
            List.of("Starter", "Medium", "Large", "Extra-Large");

    private final ClientRepository clientRepository;
    private final AbonnementRepository abonnementRepository;
    private final MikroTikService mikroTikService;
    private final WahaNotificationService wahaNotificationService;

    public ClientController(
            ClientRepository clientRepository,
            AbonnementRepository abonnementRepository,
            MikroTikService mikroTikService,
            WahaNotificationService wahaNotificationService) {
        this.clientRepository = clientRepository;
        this.abonnementRepository = abonnementRepository;
        this.mikroTikService = mikroTikService;
        this.wahaNotificationService = wahaNotificationService;
    }

    public static class CreateClientWithAbonnementRequest {
        private String nom;
        private String prenom;
        private String telephone;
        private String macAdresse;
        private String email;
        private String positionGps;
        private String profilOffre;
        private LocalDateTime activation;
        private LocalDateTime expiration;
        private String commentaire;
        private BigDecimal puissanceSignal;

        public String getNom() { return nom; }
        public void setNom(String nom) { this.nom = nom; }
        public String getPrenom() { return prenom; }
        public void setPrenom(String prenom) { this.prenom = prenom; }
        public String getTelephone() { return telephone; }
        public void setTelephone(String telephone) { this.telephone = telephone; }
        public String getMacAdresse() { return macAdresse; }
        public void setMacAdresse(String macAdresse) { this.macAdresse = macAdresse; }
        public String getEmail() { return email; }
        public void setEmail(String email) { this.email = email; }
        public String getPositionGps() { return positionGps; }
        public void setPositionGps(String positionGps) { this.positionGps = positionGps; }
        public String getProfilOffre() { return profilOffre; }
        public void setProfilOffre(String profilOffre) { this.profilOffre = profilOffre; }
        public LocalDateTime getActivation() { return activation; }
        public void setActivation(LocalDateTime activation) { this.activation = activation; }
        public LocalDateTime getExpiration() { return expiration; }
        public void setExpiration(LocalDateTime expiration) { this.expiration = expiration; }
        public String getCommentaire() { return commentaire; }
        public void setCommentaire(String commentaire) { this.commentaire = commentaire; }
        public BigDecimal getPuissanceSignal() { return puissanceSignal; }
        public void setPuissanceSignal(BigDecimal puissanceSignal) { this.puissanceSignal = puissanceSignal; }
    }

    // 0. Récupérer les user profiles Hotspot depuis MikroTik
    @GetMapping("/profiles")
    @PreAuthorize("hasRole('ADMIN') or hasRole('STAFF')")
    public ResponseEntity<List<String>> getHotspotProfiles() {
        try {
            List<String> profiles = mikroTikService.getHotspotUserProfiles();
            System.out.println("Profils MikroTik récupérés (" + profiles.size() + ") : " + profiles);
            if (profiles == null || profiles.isEmpty()) {
                return ResponseEntity.ok(DEFAULT_PROFILES);
            }
            return ResponseEntity.ok(profiles);
        } catch (Exception e) {
            System.err.println("Erreur lecture profils MikroTik, repli par défaut : " + e.getMessage());
            return ResponseEntity.ok(DEFAULT_PROFILES);
        }
    }

    @GetMapping("/profiles/debug")
    @PreAuthorize("hasRole('ADMIN') or hasRole('STAFF')")
    public ResponseEntity<?> debugHotspotProfiles() {
        try {
            List<String> profiles = mikroTikService.getHotspotUserProfiles();
            return ResponseEntity.ok(Map.of(
                    "count", profiles.size(),
                    "profiles", profiles
            ));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY).body(Map.of(
                    "error", e.getMessage()
            ));
        }
    }

    // 1. Lister tous les clients
    @GetMapping
    @PreAuthorize("hasRole('ADMIN') or hasRole('STAFF')")
    public ResponseEntity<List<ClientEntity>> getAllClients() {
        return ResponseEntity.ok(clientRepository.findAllWithAbonnements());
    }

    // 2. Récupérer un client par ID
    @GetMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or hasRole('STAFF')")
    public ResponseEntity<ClientEntity> getClientById(@PathVariable Long id) {
        return clientRepository.findById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    // 3. Créer un client + associer un abonnement + créer l'utilisateur sur MikroTik et persister son .id
    @PostMapping
    @PreAuthorize("hasRole('ADMIN') or hasRole('STAFF')")
    @Transactional
    public ResponseEntity<?> createClient(@RequestBody CreateClientWithAbonnementRequest clientRequest) {
        if (clientRequest.getNom() == null || clientRequest.getNom().isBlank()
                || clientRequest.getPrenom() == null || clientRequest.getPrenom().isBlank()
                || clientRequest.getTelephone() == null || clientRequest.getTelephone().isBlank()) {
            return ResponseEntity.badRequest()
                    .body("Les champs nom, prenom et telephone sont obligatoires.");
        }

        ClientEntity nouveauClient = new ClientEntity();
        nouveauClient.setNom(clientRequest.getNom().trim());
        nouveauClient.setPrenom(clientRequest.getPrenom().trim());
        nouveauClient.setPositionGps(clientRequest.getPositionGps());
        nouveauClient.setTelephone(clientRequest.getTelephone().trim());

        if (clientRequest.getMacAdresse() != null && !clientRequest.getMacAdresse().isBlank()) {
            nouveauClient.setMacAdresse(clientRequest.getMacAdresse().trim().toUpperCase());
        }

        if (clientRequest.getEmail() != null && !clientRequest.getEmail().isBlank()) {
            nouveauClient.setEmail(clientRequest.getEmail().trim());
        } else {
            nouveauClient.setEmail(null);
        }

        LocalDateTime now = LocalDateTime.now();
        LocalDateTime activationDate = clientRequest.getActivation() != null ? clientRequest.getActivation() : now;
        LocalDateTime expirationDate = clientRequest.getExpiration() != null
                ? clientRequest.getExpiration()
                : activationDate.plusDays(30);

        String profilNormalise = normalizeProfilOffre(clientRequest.getProfilOffre());
        String clientName = buildClientCommentName(nouveauClient);
        String normalizedPhone = wahaNotificationService.normalizePhoneDigits(nouveauClient.getTelephone());
        String phoneSuffix = normalizedPhone.isBlank() ? "0" : normalizedPhone;
        String formattedComment = expirationDate.format(COMMENT_DATE_FORMAT)
                + "-" + phoneSuffix + "|" + clientName;

        AbonnementEntity abonnement = new AbonnementEntity();
        abonnement.setProfilOffre(profilNormalise);
        abonnement.setActivation(activationDate);
        abonnement.setExpiration(expirationDate);
        abonnement.setPuissanceSignal(clientRequest.getPuissanceSignal());
        abonnement.setCommentaire(
                (clientRequest.getCommentaire() != null && !clientRequest.getCommentaire().isBlank())
                        ? clientRequest.getCommentaire().trim()
                        : formattedComment
        );
        nouveauClient.addAbonnement(abonnement);

        if (nouveauClient.getMacAdresse() != null && !nouveauClient.getMacAdresse().isBlank()) {
            String nomPourEmail = buildNomPourEmail(nouveauClient.getNom());
            String mikrotikEmail = phoneSuffix + "|" + nomPourEmail + "@anguissa.go";

            MikrotikActionResult mtResult = mikroTikService.createHotspotUserByMac(
                    nouveauClient.getMacAdresse(),
                    profilNormalise,
                    formattedComment,
                    mikrotikEmail,
                    "hotspot1"
            );
            if (!mtResult.success()) {
                Map<String, Object> errorBody = new LinkedHashMap<>();
                errorBody.put("message", "Échec de la création de l'utilisateur sur MikroTik.");
                errorBody.put("mikrotikStatus", mtResult.statusCode());
                errorBody.put("mikrotikResponse", mtResult.responseBody());
                return ResponseEntity.status(HttpStatus.BAD_GATEWAY).body(errorBody);
            }
            if (mtResult.mikrotikId() != null && !mtResult.mikrotikId().isBlank()) {
                nouveauClient.setMikrotikId(mtResult.mikrotikId().trim());
            }
        }

        ClientEntity savedClient = clientRepository.save(nouveauClient);
        return ResponseEntity.status(HttpStatus.CREATED).body(savedClient);
    }

    // 4. Mettre à jour un client
    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or hasRole('STAFF')")
    public ResponseEntity<?> updateClient(
            @PathVariable Long id,
            @RequestBody ClientEntity clientRequest) {

        return clientRepository.findById(id)
                .map(existingClient -> {
                    if (clientRequest.getNom() != null && !clientRequest.getNom().isBlank()) {
                        existingClient.setNom(clientRequest.getNom().trim());
                    }
                    if (clientRequest.getPrenom() != null && !clientRequest.getPrenom().isBlank()) {
                        existingClient.setPrenom(clientRequest.getPrenom().trim());
                    }
                    if (clientRequest.getPositionGps() != null) {
                        existingClient.setPositionGps(clientRequest.getPositionGps());
                    }
                    if (clientRequest.getTelephone() != null && !clientRequest.getTelephone().isBlank()) {
                        existingClient.setTelephone(clientRequest.getTelephone().trim());
                    }
                    if (clientRequest.getMacAdresse() != null) {
                        String macTrimmed = clientRequest.getMacAdresse().trim();
                        existingClient.setMacAdresse(macTrimmed.isEmpty() ? null : macTrimmed.toUpperCase());
                    }
                    if (clientRequest.getEmail() != null) {
                        String emailTrimmed = clientRequest.getEmail().trim();
                        existingClient.setEmail(emailTrimmed.isEmpty() ? null : emailTrimmed);
                    }

                    ClientEntity updatedClient = clientRepository.save(existingClient);
                    return ResponseEntity.ok(updatedClient);
                })
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    // 5. Supprimer un client
    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> deleteClient(@PathVariable Long id) {
        if (!clientRepository.existsById(id)) {
            return ResponseEntity.notFound().build();
        }
        clientRepository.deleteById(id);
        return ResponseEntity.ok().body("Client supprimé avec succès.");
    }

    @PostMapping("/{clientId}/desactiver")
    @PreAuthorize("hasRole('ADMIN') or hasRole('STAFF')")
    public ResponseEntity<?> desactiverClient(@PathVariable Long clientId) {
        return clientRepository.findById(clientId)
                .map(client -> {
                    String idMikrotik = client.getMikrotikId();
                    if (idMikrotik == null || idMikrotik.isBlank()) {
                        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                                .body(Map.of(
                                        "message", "Aucun idMikrotik enregistré en base pour ce client.",
                                        "clientId", clientId
                                ));
                    }

                    MikrotikActionResult result = mikroTikService.patchDisabledByMikrotikId(idMikrotik.trim(), true);
                    if (!result.success()) {
                        Map<String, Object> errorBody = new LinkedHashMap<>();
                        errorBody.put("message", "Impossible de suspendre l'utilisateur sur MikroTik.");
                        errorBody.put("mikrotikStatus", result.statusCode());
                        errorBody.put("mikrotikId", result.mikrotikId());
                        errorBody.put("mikrotikResponse", result.responseBody());

                        int code = result.statusCode() >= 400 ? result.statusCode() : 400;
                        return ResponseEntity.status(code).body(errorBody);
                    }

                    return ResponseEntity.ok(Map.of(
                            "status", "SUSPENDED",
                            "clientId", clientId,
                            "mikrotikId", result.mikrotikId(),
                            "mikrotikStatus", result.statusCode(),
                            "mikrotikEnabled", false
                    ));
                })
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PostMapping("/{clientId}/activer")
    @PreAuthorize("hasRole('ADMIN') or hasRole('STAFF')")
    public ResponseEntity<?> activerClient(@PathVariable Long clientId) {
        return clientRepository.findById(clientId)
                .map(client -> {
                    String idMikrotik = client.getMikrotikId();
                    if (idMikrotik == null || idMikrotik.isBlank()) {
                        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                                .body(Map.of(
                                        "message", "Aucun idMikrotik enregistré en base pour ce client.",
                                        "clientId", clientId
                                ));
                    }

                    MikrotikActionResult result = mikroTikService.patchDisabledByMikrotikId(idMikrotik.trim(), false);
                    if (!result.success()) {
                        Map<String, Object> errorBody = new LinkedHashMap<>();
                        errorBody.put("message", "Impossible de réactiver l'utilisateur sur MikroTik.");
                        errorBody.put("mikrotikStatus", result.statusCode());
                        errorBody.put("mikrotikId", result.mikrotikId());
                        errorBody.put("mikrotikResponse", result.responseBody());

                        int code = result.statusCode() >= 400 ? result.statusCode() : 400;
                        return ResponseEntity.status(code).body(errorBody);
                    }

                    return ResponseEntity.ok(Map.of(
                            "status", "ACTIVE",
                            "clientId", clientId,
                            "mikrotikId", result.mikrotikId(),
                            "mikrotikStatus", result.statusCode(),
                            "mikrotikEnabled", true
                    ));
                })
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    private String normalizeProfilOffre(String profil) {
        if (profil == null || profil.isBlank()) {
            return "Starter";
        }
        String trimmed = profil.trim();
        return switch (trimmed.toLowerCase()) {
            case "starter" -> "Starter";
            case "medium" -> "Medium";
            case "large" -> "Large";
            case "extra-large", "extralarge", "extra large" -> "Extra-Large";
            default -> trimmed;
        };
    }

    private String buildNomPourEmail(String nom) {
        if (nom == null || nom.isBlank()) {
            return "Client";
        }
        String cleaned = nom.trim().replaceAll("\\s+", "");
        return cleaned.isBlank() ? "Client" : cleaned;
    }

    private String buildClientCommentName(ClientEntity client) {
        String nom = client.getNom() != null ? client.getNom().trim() : "";
        String prenom = client.getPrenom() != null ? client.getPrenom().trim() : "";
        String full = (nom + (prenom.isBlank() ? "" : " " + prenom)).trim().replaceAll("\\s+", " ");
        return full.isBlank() ? "Client" : full;
    }
}