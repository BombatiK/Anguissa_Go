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
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.anguissago.staffapi.models.AbonnementEntity;
import com.anguissago.staffapi.models.ClientEntity;
import com.anguissago.staffapi.models.MouvementFinanceMensuelEntity;
import com.anguissago.staffapi.repository.AbonnementRepository;
import com.anguissago.staffapi.repository.ClientRepository;
import com.anguissago.staffapi.service.FinanceComptabiliteService;
import com.anguissago.staffapi.service.MikroTikService;
import com.anguissago.staffapi.service.MikroTikService.MikrotikActionResult;
import com.anguissago.staffapi.service.WahaNotificationService;

@RestController
@RequestMapping("/api/abonnements")
@CrossOrigin(origins = "*", maxAge = 3600)
public class AbonnementController {

    private static final int DUREE_RENOUVELLEMENT_JOURS = 30;
    private static final DateTimeFormatter COMMENT_DATE_FORMAT =
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    private final AbonnementRepository abonnementRepository;
    private final ClientRepository clientRepository;
    private final MikroTikService mikroTikService;
    private final WahaNotificationService wahaNotificationService;
    private final FinanceComptabiliteService financeComptabiliteService;

    public AbonnementController(
            AbonnementRepository abonnementRepository,
            ClientRepository clientRepository,
            MikroTikService mikroTikService,
            WahaNotificationService wahaNotificationService,
            FinanceComptabiliteService financeComptabiliteService) {
        this.abonnementRepository = abonnementRepository;
        this.clientRepository = clientRepository;
        this.mikroTikService = mikroTikService;
        this.wahaNotificationService = wahaNotificationService;
        this.financeComptabiliteService = financeComptabiliteService;
    }

    public static class RenouvellementRequest {
        private String profilOffre;
        private Integer jours;
        private BigDecimal puissanceSignal;

        public String getProfilOffre() {
            return profilOffre;
        }

        public void setProfilOffre(String profilOffre) {
            this.profilOffre = profilOffre;
        }

        public Integer getJours() {
            return jours;
        }

        public void setJours(Integer jours) {
            this.jours = jours;
        }

        public BigDecimal getPuissanceSignal() {
            return puissanceSignal;
        }

        public void setPuissanceSignal(BigDecimal puissanceSignal) {
            this.puissanceSignal = puissanceSignal;
        }
    }

    public static class AbonnementUpsertRequest {
        private String profilOffre;
        private LocalDateTime activation;
        private LocalDateTime expiration;
        private BigDecimal puissanceSignal;
        private String commentaire;

        public String getProfilOffre() {
            return profilOffre;
        }

        public void setProfilOffre(String profilOffre) {
            this.profilOffre = profilOffre;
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

        public BigDecimal getPuissanceSignal() {
            return puissanceSignal;
        }

        public void setPuissanceSignal(BigDecimal puissanceSignal) {
            this.puissanceSignal = puissanceSignal;
        }

        public String getCommentaire() {
            return commentaire;
        }

        public void setCommentaire(String commentaire) {
            this.commentaire = commentaire;
        }
    }

    @GetMapping("/client/{clientId}")
    @PreAuthorize("hasRole('ADMIN') or hasRole('SUPER_ADMIN')")
    @Transactional(readOnly = true)
    public ResponseEntity<?> getAbonnementsByClient(@PathVariable Long clientId) {
        if (!clientRepository.existsById(clientId)) {
            return ResponseEntity.notFound().build();
        }
        List<AbonnementEntity> abonnements = abonnementRepository.findByClientIdOrderByIdDesc(clientId);
        return ResponseEntity.ok(abonnements);
    }

    @PostMapping("/client/{clientId}")
    @PreAuthorize("hasRole('ADMIN') or hasRole('SUPER_ADMIN')")
    @Transactional
    public ResponseEntity<?> creerAbonnementPourClient(
            @PathVariable Long clientId,
            @RequestBody AbonnementUpsertRequest request) {

        return clientRepository.findById(clientId)
                .map(client -> {
                    AbonnementEntity abo = new AbonnementEntity();
                    abo.setClient(client);
                    appliquerChampsAbonnement(abo, request);
                    AbonnementEntity saved = abonnementRepository.saveAndFlush(abo);
                    return ResponseEntity.status(HttpStatus.CREATED).body(saved);
                })
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PutMapping("/{abonnementId}")
    @PreAuthorize("hasRole('ADMIN') or hasRole('SUPER_ADMIN')")
    @Transactional
    public ResponseEntity<?> modifierAbonnement(
            @PathVariable Long abonnementId,
            @RequestBody AbonnementUpsertRequest request) {

        return abonnementRepository.findById(abonnementId)
                .map(abo -> {
                    appliquerChampsAbonnement(abo, request);
                    AbonnementEntity saved = abonnementRepository.saveAndFlush(abo);
                    return ResponseEntity.ok(saved);
                })
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    private void appliquerChampsAbonnement(AbonnementEntity abo, AbonnementUpsertRequest request) {
        if (request == null) {
            return;
        }
        if (request.getProfilOffre() != null && !request.getProfilOffre().isBlank()) {
            abo.setProfilOffre(normalizeProfilOffre(request.getProfilOffre()));
        }
        if (request.getActivation() != null) {
            abo.setActivation(request.getActivation());
        }
        if (request.getExpiration() != null) {
            abo.setExpiration(request.getExpiration());
        }
        abo.setPuissanceSignal(request.getPuissanceSignal());
        if (request.getCommentaire() != null) {
            abo.setCommentaire(truncate(request.getCommentaire().trim(), 180));
        }
    }

    @PostMapping("/{abonnementId}/renouveler")
    @PreAuthorize("hasRole('ADMIN') or hasRole('SUPER_ADMIN')")
    @Transactional
    public ResponseEntity<?> renouvelerAbonnement(
            @PathVariable Long abonnementId,
            @RequestBody(required = false) RenouvellementRequest request) {

        return abonnementRepository.findById(abonnementId)
                .map(abonnement -> {
                    ClientEntity client = abonnement.getClient();
                    if (client == null) {
                        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                                .body(Map.of("message", "Client introuvable pour cet abonnement."));
                    }

                    int joursAjoutes = DUREE_RENOUVELLEMENT_JOURS;

                    if (request != null && request.getProfilOffre() != null && !request.getProfilOffre().isBlank()) {
                        abonnement.setProfilOffre(normalizeProfilOffre(request.getProfilOffre()));
                    } else if (abonnement.getProfilOffre() == null || abonnement.getProfilOffre().isBlank()) {
                        abonnement.setProfilOffre("Starter");
                    }

                    if (request != null && request.getPuissanceSignal() != null) {
                        abonnement.setPuissanceSignal(request.getPuissanceSignal());
                    }

                    LocalDateTime maintenant = LocalDateTime.now();
                    boolean clientEncoreActif = !Boolean.TRUE.equals(client.getDisabled());
                    boolean expirationDansLeFutur = abonnement.getExpiration() != null
                            && abonnement.getExpiration().isAfter(maintenant);

                    LocalDateTime dateBase = (clientEncoreActif && expirationDansLeFutur)
                            ? abonnement.getExpiration()
                            : maintenant;
                    LocalDateTime nouvelleExpiration = dateBase.plusDays(joursAjoutes);

                    String cleanPhone = wahaNotificationService.normalizePhoneDigits(client.getTelephone());
                    String phoneSuffix = (cleanPhone != null && !cleanPhone.isBlank()) ? cleanPhone : "0";
                    String clientLabel = (client.getNom() != null && !client.getNom().isBlank())
                            ? client.getNom().trim()
                            : "Client";
                    String nouveauCommentaire = truncate(
                            nouvelleExpiration.format(COMMENT_DATE_FORMAT) + "-" + phoneSuffix + "|" + clientLabel,
                            180
                    );

                    if ((client.getMikrotikId() != null && !client.getMikrotikId().isBlank())
                            || (client.getMacAdresse() != null && !client.getMacAdresse().isBlank())) {
                        MikrotikActionResult mtResult = mikroTikService.renewHotspotUserFullReset(
                                client.getMikrotikId(),
                                client.getMacAdresse(),
                                nouveauCommentaire
                        );
                        if (!mtResult.success()) {
                            Map<String, Object> errorBody = new LinkedHashMap<>();
                            errorBody.put("message", "Echec du renouvellement cote MikroTik.");
                            errorBody.put("mikrotikStatus", mtResult.statusCode());
                            errorBody.put("mikrotikResponse", mtResult.responseBody());
                            return ResponseEntity.status(HttpStatus.BAD_GATEWAY).body(errorBody);
                        }
                        if (mtResult.mikrotikId() != null && !mtResult.mikrotikId().isBlank()) {
                            client.setMikrotikId(truncate(mtResult.mikrotikId().trim(), 32));
                        }
                    }

                    if (!(clientEncoreActif && expirationDansLeFutur) || abonnement.getActivation() == null) {
                        abonnement.setActivation(maintenant);
                    }
                    abonnement.setExpiration(nouvelleExpiration);
                    abonnement.setCommentaire(nouveauCommentaire);
                    AbonnementEntity savedAbonnement = abonnementRepository.saveAndFlush(abonnement);

                    if (Boolean.TRUE.equals(client.getDisabled())) {
                        client.setDisabled(false);
                    }
                    ClientEntity savedClient = clientRepository.saveAndFlush(client);

                    MouvementFinanceMensuelEntity mouvementFinance =
                            financeComptabiliteService.enregistrerRenouvellement(savedClient, savedAbonnement);

                    boolean wahaSent = false;
                    try {
                        String nomComplet = ((savedClient.getPrenom() != null ? savedClient.getPrenom().trim() : "")
                                + " " + (savedClient.getNom() != null ? savedClient.getNom().trim() : "")).trim();
                        if (nomComplet.isBlank()) {
                            nomComplet = clientLabel;
                        }
                        wahaSent = wahaNotificationService.sendRenewalConfirmation(
                                savedClient.getTelephone(),
                                nomComplet,
                                savedAbonnement.getProfilOffre(),
                                savedAbonnement.getExpiration()
                        );
                    } catch (Exception e) {
                        System.err.println("Erreur lors de l'envoi de la notification WAHA : " + e.getMessage());
                    }

                    Map<String, Object> response = new LinkedHashMap<>();
                    response.put("status", "RENEWED");
                    response.put("joursAjoutes", joursAjoutes);
                    response.put("baseRenouvellement", (clientEncoreActif && expirationDansLeFutur)
                            ? "EXPIRATION"
                            : "RENOUVELLEMENT");
                    response.put("abonnement", savedAbonnement);
                    response.put("mouvementFinance", mouvementFinance);
                    response.put("wahaNotificationSent", wahaSent);
                    return ResponseEntity.ok(response);
                })
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    private String normalizeProfilOffre(String profil) {
        String trimmed = profil.trim();
        return switch (trimmed.toLowerCase()) {
            case "starter" -> "Starter";
            case "medium" -> "Medium";
            case "large" -> "Large";
            case "extra-large", "extralarge", "extra large" -> "Extra-Large";
            default -> trimmed;
        };
    }

    private String truncate(String value, int maxLen) {
        if (value == null || value.length() <= maxLen) {
            return value;
        }
        return value.substring(0, maxLen);
    }
}