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
@RequestMapping("/api/abonnements")
@CrossOrigin(origins = "*", maxAge = 3600)
public class AbonnementController {

    private static final DateTimeFormatter COMMENT_DATE_FORMAT =
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    private final AbonnementRepository abonnementRepository;
    private final ClientRepository clientRepository;
    private final MikroTikService mikroTikService;
    private final WahaNotificationService wahaNotificationService;

    public AbonnementController(
            AbonnementRepository abonnementRepository,
            ClientRepository clientRepository,
            MikroTikService mikroTikService,
            WahaNotificationService wahaNotificationService) {
        this.abonnementRepository = abonnementRepository;
        this.clientRepository = clientRepository;
        this.mikroTikService = mikroTikService;
        this.wahaNotificationService = wahaNotificationService;
    }

    public static class AbonnementRequest {
        private Long clientId;
        private LocalDateTime activation;
        private LocalDateTime expiration;
        private String profilOffre;
        private String commentaire;
        private BigDecimal puissanceSignal;

        public Long getClientId() {
            return clientId;
        }

        public void setClientId(Long clientId) {
            this.clientId = clientId;
        }

        public LocalDateTime getActivation() {
            return activation;
        }

        public void setActivation(LocalDateTime activation) {
            this.activation = activation;
        }

        public LocalDateTime getExpiration() {
            return expiration;
        }

        public void setExpiration(LocalDateTime expiration) {
            this.expiration = expiration;
        }

        public String getProfilOffre() {
            return profilOffre;
        }

        public void setProfilOffre(String profilOffre) {
            this.profilOffre = profilOffre;
        }

        public String getCommentaire() {
            return commentaire;
        }

        public void setCommentaire(String commentaire) {
            this.commentaire = commentaire;
        }

        public BigDecimal getPuissanceSignal() {
            return puissanceSignal;
        }

        public void setPuissanceSignal(BigDecimal puissanceSignal) {
            this.puissanceSignal = puissanceSignal;
        }
    }

    @GetMapping
    @PreAuthorize("hasRole('ADMIN') or hasRole('STAFF')")
    public ResponseEntity<List<AbonnementEntity>> getAllAbonnements() {
        return ResponseEntity.ok(abonnementRepository.findAll());
    }

    @GetMapping("/client/{clientId}")
    @PreAuthorize("hasRole('ADMIN') or hasRole('STAFF')")
    public ResponseEntity<?> getAbonnementsByClient(@PathVariable Long clientId) {
        if (!clientRepository.existsById(clientId)) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok(abonnementRepository.findByClient_IdOrderByDateCreationDesc(clientId));
    }

    @GetMapping("/actifs")
    @PreAuthorize("hasRole('ADMIN') or hasRole('STAFF')")
    public ResponseEntity<List<AbonnementEntity>> getAbonnementsActifs() {
        return ResponseEntity.ok(abonnementRepository.findAbonnementsActifs(LocalDateTime.now()));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or hasRole('STAFF')")
    public ResponseEntity<AbonnementEntity> getAbonnementById(@PathVariable Long id) {
        return abonnementRepository.findById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN') or hasRole('STAFF')")
    public ResponseEntity<?> createAbonnement(@RequestBody AbonnementRequest request) {
        if (request.getClientId() == null) {
            return ResponseEntity.badRequest().body("Le champ clientId est obligatoire.");
        }

        return clientRepository.findById(request.getClientId())
                .map(client -> saveNewAbonnementForClient(client, request))
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PostMapping("/client/{clientId}")
    @PreAuthorize("hasRole('ADMIN') or hasRole('STAFF')")
    public ResponseEntity<?> createAbonnementForClient(
            @PathVariable Long clientId,
            @RequestBody AbonnementRequest request) {

        return clientRepository.findById(clientId)
                .map(client -> saveNewAbonnementForClient(client, request))
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or hasRole('STAFF')")
    public ResponseEntity<?> updateAbonnement(
            @PathVariable Long id,
            @RequestBody AbonnementRequest request) {

        return abonnementRepository.findById(id)
                .map(existing -> {
                    if (request.getActivation() != null) {
                        existing.setActivation(request.getActivation());
                    }
                    if (request.getExpiration() != null) {
                        existing.setExpiration(request.getExpiration());
                    }
                    if (request.getPuissanceSignal() != null) {
                        existing.setPuissanceSignal(request.getPuissanceSignal());
                    }
                    if (request.getProfilOffre() != null) {
                        String profilTrimmed = request.getProfilOffre().trim();
                        existing.setProfilOffre(profilTrimmed.isEmpty() ? null : profilTrimmed);
                    }
                    if (request.getCommentaire() != null) {
                        String commentaireTrimmed = request.getCommentaire().trim();
                        existing.setCommentaire(commentaireTrimmed.isEmpty() ? null : commentaireTrimmed);
                    }

                    AbonnementEntity updated = abonnementRepository.save(existing);
                    return ResponseEntity.ok(updated);
                })
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or hasRole('STAFF')")
    public ResponseEntity<?> deleteAbonnement(@PathVariable Long id) {
        if (!abonnementRepository.existsById(id)) {
            return ResponseEntity.notFound().build();
        }
        abonnementRepository.deleteById(id);
        return ResponseEntity.ok().body("Abonnement supprimé avec succès.");
    }

    private ResponseEntity<AbonnementEntity> saveNewAbonnementForClient(
            ClientEntity client,
            AbonnementRequest request) {

        AbonnementEntity nouvelAbonnement = new AbonnementEntity();
        nouvelAbonnement.setActivation(request.getActivation());
        nouvelAbonnement.setExpiration(request.getExpiration());
        nouvelAbonnement.setPuissanceSignal(request.getPuissanceSignal());

        if (request.getProfilOffre() != null && !request.getProfilOffre().isBlank()) {
            nouvelAbonnement.setProfilOffre(request.getProfilOffre().trim());
        } else {
            nouvelAbonnement.setProfilOffre(null);
        }

        if (request.getCommentaire() != null && !request.getCommentaire().isBlank()) {
            nouvelAbonnement.setCommentaire(request.getCommentaire().trim());
        } else {
            nouvelAbonnement.setCommentaire(null);
        }

        client.addAbonnement(nouvelAbonnement);
        AbonnementEntity saved = abonnementRepository.save(nouvelAbonnement);
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }

    @PostMapping("/{abonnementId}/renew")
    @PreAuthorize("hasRole('ADMIN') or hasRole('STAFF')")
    @Transactional
    public ResponseEntity<?> renouvelerAbonnement30Jours(@PathVariable Long abonnementId) {
        return abonnementRepository.findById(abonnementId)
                .map(abo -> {
                    ClientEntity aboClient = abo.getClient();
                    if (aboClient == null || aboClient.getId() == null) {
                        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                                .body(Map.of("message", "Aucun client rattaché à cet abonnement."));
                    }

                    // Récupération directe en base du mikrotikId et des informations du client
                    ClientEntity client = clientRepository.findById(aboClient.getId())
                            .orElse(aboClient);

                    LocalDateTime now = LocalDateTime.now();
                    LocalDateTime expActuelle = abo.getExpiration();
                    LocalDateTime baseDate = (expActuelle != null && expActuelle.isAfter(now))
                            ? expActuelle
                            : now;

                    LocalDateTime nouvelleExpiration = baseDate.plusDays(30);
                    if (abo.getActivation() == null || (expActuelle != null && !expActuelle.isAfter(now))) {
                        abo.setActivation(now);
                    }
                    abo.setExpiration(nouvelleExpiration);

                    String clientName = buildClientCommentName(client);
                    String normalizedPhone = wahaNotificationService.normalizePhoneDigits(client.getTelephone());
                    String phoneSuffix = normalizedPhone.isBlank() ? "0" : normalizedPhone;
                    String formattedComment = nouvelleExpiration.format(COMMENT_DATE_FORMAT)
                            + "-" + phoneSuffix + "|" + clientName;

                    abo.setCommentaire(formattedComment);
                    AbonnementEntity savedAbo = abonnementRepository.save(abo);

                    // Mise à jour du commentaire sur MikroTik + actualisation session active
                    MikrotikActionResult mtResult = mikroTikService.updateHotspotUserComment(
                            client.getMikrotikId(),
                            client.getMacAdresse(),
                            formattedComment
                    );
                    if (mtResult.success()) {
                        mikroTikService.refreshActiveSessionByMac(client.getMacAdresse());
                    }

                    // Envoi de la confirmation via WAHA vers le numéro récupéré en base
                    boolean wahaSent = wahaNotificationService.sendRenewalConfirmation(
                            phoneSuffix,
                            clientName,
                            savedAbo.getProfilOffre(),
                            nouvelleExpiration
                    );

                    Map<String, Object> response = new LinkedHashMap<>();
                    response.put("abonnementId", savedAbo.getId());
                    response.put("clientId", client.getId());
                    response.put("mikrotikId", client.getMikrotikId());
                    response.put("phoneSuffix", phoneSuffix);
                    response.put("activation", savedAbo.getActivation());
                    response.put("expiration", savedAbo.getExpiration());
                    response.put("commentaire", formattedComment);
                    response.put("mikrotikCommentUpdated", mtResult.success());
                    response.put("mikrotikStatus", mtResult.statusCode());
                    response.put("wahaSent", wahaSent);

                    return ResponseEntity.ok(response);
                })
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    private String buildClientCommentName(ClientEntity client) {
        String nom = client.getNom() != null ? client.getNom().trim() : "";
        String prenom = client.getPrenom() != null ? client.getPrenom().trim() : "";
        String full = (nom + (prenom.isBlank() ? "" : " " + prenom)).trim().replaceAll("\\s+", " ");
        return full.isBlank() ? "Client" : full.toUpperCase();
    }
}