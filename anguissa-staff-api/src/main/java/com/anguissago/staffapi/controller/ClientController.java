package com.anguissago.staffapi.controller;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import org.springframework.dao.DataIntegrityViolationException;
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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.anguissago.staffapi.models.AbonnementEntity;
import com.anguissago.staffapi.models.ClientEntity;
import com.anguissago.staffapi.repository.AbonnementRepository;
import com.anguissago.staffapi.repository.ClientRepository;
import com.anguissago.staffapi.repository.PrestataireRepository;
import com.anguissago.staffapi.service.MikroTikService;
import com.anguissago.staffapi.service.MikroTikService.MikrotikActionResult;
import com.anguissago.staffapi.service.MikroTikService.MikrotikHotspotUser;
import com.anguissago.staffapi.service.WahaNotificationService;

@RestController
@RequestMapping("/api/clients")
@CrossOrigin(origins = "*", maxAge = 3600)
public class ClientController {

    private static final DateTimeFormatter COMMENT_DATE_FORMAT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    private static final List<DateTimeFormatter> COMMENT_EXPIRATION_FORMATTERS = List.of(
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss"),
            DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss"),
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm"),
            DateTimeFormatter.ofPattern("MMM/dd/yyyy HH:mm:ss", Locale.ENGLISH),
            DateTimeFormatter.ofPattern("MMM/dd/yyyy HH:mm:ss", Locale.FRENCH),
            DateTimeFormatter.ofPattern("MMM/d/yyyy HH:mm:ss", Locale.ENGLISH),
            DateTimeFormatter.ofPattern("MMM/d/yyyy HH:mm:ss", Locale.FRENCH),
            DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm:ss"),
            DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm"));

    private static final List<String> DEFAULT_PROFILES = List.of("Starter", "Medium", "Large", "Extra-Large");

    private final ClientRepository clientRepository;
    private final AbonnementRepository abonnementRepository;
    private final PrestataireRepository prestataireRepository;
    private final MikroTikService mikroTikService;
    private final WahaNotificationService wahaNotificationService;

    public ClientController(
            ClientRepository clientRepository,
            AbonnementRepository abonnementRepository,
            PrestataireRepository prestataireRepository,
            MikroTikService mikroTikService,
            WahaNotificationService wahaNotificationService) {
        this.clientRepository = clientRepository;
        this.abonnementRepository = abonnementRepository;
        this.prestataireRepository = prestataireRepository;
        this.mikroTikService = mikroTikService;
        this.wahaNotificationService = wahaNotificationService;
    }

    private record PreservedClientMeta(
            String macAdresse,
            String mikrotikId,
            String telephone,
            String nom,
            String positionGps,
            String sourceType,
            Long prestataireId) {
    }

    public static class CreateClientWithAbonnementRequest {
        private String nom;
        private String prenom;
        private String telephone;
        private String macAdresse;
        private String email;
        private String positionGps;
        private String sourceType;
        private Long prestataireId;
        private String profilOffre;
        private LocalDateTime activation;
        private LocalDateTime expiration;
        private String commentaire;
        private BigDecimal puissanceSignal;

        public String getNom() {
            return nom;
        }

        public void setNom(String nom) {
            this.nom = nom;
        }

        public String getPrenom() {
            return prenom;
        }

        public void setPrenom(String prenom) {
            this.prenom = prenom;
        }

        public String getTelephone() {
            return telephone;
        }

        public void setTelephone(String telephone) {
            this.telephone = telephone;
        }

        public String getMacAdresse() {
            return macAdresse;
        }

        public void setMacAdresse(String macAdresse) {
            this.macAdresse = macAdresse;
        }

        public String getEmail() {
            return email;
        }

        public void setEmail(String email) {
            this.email = email;
        }

        public String getPositionGps() {
            return positionGps;
        }

        public void setPositionGps(String positionGps) {
            this.positionGps = positionGps;
        }

        public String getSourceType() {
            return sourceType;
        }

        public void setSourceType(String sourceType) {
            this.sourceType = sourceType;
        }

        public Long getPrestataireId() {
            return prestataireId;
        }

        public void setPrestataireId(Long prestataireId) {
            this.prestataireId = prestataireId;
        }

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

    public static class UpdateClientRequest {
        private String nom;
        private String prenom;
        private String telephone;
        private String macAdresse;
        private String email;
        private String positionGps;
        private String sourceType;
        private Long prestataireId;
        private BigDecimal puissanceSignal;

        public String getNom() {
            return nom;
        }

        public void setNom(String nom) {
            this.nom = nom;
        }

        public String getPrenom() {
            return prenom;
        }

        public void setPrenom(String prenom) {
            this.prenom = prenom;
        }

        public String getTelephone() {
            return telephone;
        }

        public void setTelephone(String telephone) {
            this.telephone = telephone;
        }

        public String getMacAdresse() {
            return macAdresse;
        }

        public void setMacAdresse(String macAdresse) {
            this.macAdresse = macAdresse;
        }

        public String getEmail() {
            return email;
        }

        public void setEmail(String email) {
            this.email = email;
        }

        public String getPositionGps() {
            return positionGps;
        }

        public void setPositionGps(String positionGps) {
            this.positionGps = positionGps;
        }

        public String getSourceType() {
            return sourceType;
        }

        public void setSourceType(String sourceType) {
            this.sourceType = sourceType;
        }

        public Long getPrestataireId() {
            return prestataireId;
        }

        public void setPrestataireId(Long prestataireId) {
            this.prestataireId = prestataireId;
        }

        public BigDecimal getPuissanceSignal() {
            return puissanceSignal;
        }

        public void setPuissanceSignal(BigDecimal puissanceSignal) {
            this.puissanceSignal = puissanceSignal;
        }
    }

    public static class MikroTikLoginSyncRequest {
        private String mikrotikId;
        private String username;
        private String macAdresse;
        private String profilOffre;
        private String email;
        private String commentaire;
        private String ipAddress;
        private String server;
        private Boolean disabled;

        public String getMikrotikId() {
            return mikrotikId;
        }

        public void setMikrotikId(String mikrotikId) {
            this.mikrotikId = mikrotikId;
        }

        public String getUsername() {
            return username;
        }

        public void setUsername(String username) {
            this.username = username;
        }

        public String getMacAdresse() {
            return macAdresse;
        }

        public void setMacAdresse(String macAdresse) {
            this.macAdresse = macAdresse;
        }

        public String getProfilOffre() {
            return profilOffre;
        }

        public void setProfilOffre(String profilOffre) {
            this.profilOffre = profilOffre;
        }

        public String getEmail() {
            return email;
        }

        public void setEmail(String email) {
            this.email = email;
        }

        public String getCommentaire() {
            return commentaire;
        }

        public void setCommentaire(String commentaire) {
            this.commentaire = commentaire;
        }

        public String getIpAddress() {
            return ipAddress;
        }

        public void setIpAddress(String ipAddress) {
            this.ipAddress = ipAddress;
        }

        public String getServer() {
            return server;
        }

        public void setServer(String server) {
            this.server = server;
        }

        public Boolean getDisabled() {
            return disabled;
        }

        public void setDisabled(Boolean disabled) {
            this.disabled = disabled;
        }
    }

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
                    "profiles", profiles));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY).body(Map.of(
                    "error", e.getMessage()));
        }
    }

    @PostMapping("/import-mikrotik")
    @PreAuthorize("hasRole('ADMIN') or hasRole('STAFF')")
    @Transactional
    public ResponseEntity<?> importFullFromMikroTik(
            @RequestParam(name = "purge", defaultValue = "true") boolean purge) {
        try {
            List<MikrotikHotspotUser> users = mikroTikService.getAllHotspotUsers();
            if (users == null) {
                users = List.of();
            }

            List<PreservedClientMeta> preservedMetas = new ArrayList<>();
            if (purge) {
                List<ClientEntity> currentClients = clientRepository.findAllWithAbonnements();
                for (ClientEntity c : currentClients) {
                    preservedMetas.add(new PreservedClientMeta(
                            c.getMacAdresse(),
                            c.getMikrotikId(),
                            c.getTelephone(),
                            c.getNom(),
                            c.getPositionGps(),
                            c.getSourceType(),
                            c.getPrestataireId()));
                }
                abonnementRepository.deleteAllInBatch();
                clientRepository.deleteAllInBatch();
                abonnementRepository.flush();
                clientRepository.flush();
            }

            List<ClientEntity> existingClients = purge
                    ? new ArrayList<>()
                    : clientRepository.findAllWithAbonnements();

            int createdCount = 0;
            int updatedCount = 0;
            int skippedCount = 0;
            Map<String, Object> resultCounts = upsertHotspotUsers(
                    users, existingClients, preservedMetas, createdCount, updatedCount, skippedCount);

            Map<String, Object> summary = new LinkedHashMap<>();
            summary.put("status", "IMPORT_COMPLETED");
            summary.put("purged", purge);
            summary.put("totalMikrotikUsers", users.size());
            summary.put("created", resultCounts.get("created"));
            summary.put("updated", resultCounts.get("updated"));
            summary.put("unchanged", resultCounts.get("skipped"));
            return ResponseEntity.ok(summary);
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY).body(Map.of(
                    "message", "Erreur lors de l'import complet depuis MikroTik.",
                    "error", e.getMessage()));
        }
    }

    @PostMapping("/sync-mikrotik")
    @PreAuthorize("hasRole('ADMIN') or hasRole('STAFF')")
    @Transactional
    public ResponseEntity<?> syncAllFromMikroTik() {
        try {
            List<MikrotikHotspotUser> users = mikroTikService.getAllHotspotUsers();
            if (users == null) {
                users = List.of();
            }

            Set<String> activeMikrotikIds = new HashSet<>();
            Set<String> activeMacAddresses = new HashSet<>();
            Set<String> activeUsernames = new HashSet<>();

            for (MikrotikHotspotUser mtUser : users) {
                if (mtUser.id() != null && !mtUser.id().isBlank()) {
                    activeMikrotikIds.add(truncate(mtUser.id().trim(), 32));
                }
                if (mtUser.macAddress() != null && !mtUser.macAddress().isBlank()) {
                    activeMacAddresses.add(truncate(mtUser.macAddress().trim().toUpperCase(), 30));
                }
                if (mtUser.name() != null && !mtUser.name().isBlank()) {
                    activeUsernames.add(mtUser.name().trim().toLowerCase(Locale.ROOT));
                }
            }

            List<ClientEntity> existingClients = clientRepository.findAllWithAbonnements();
            int deletedCount = 0;

            Iterator<ClientEntity> iterator = existingClients.iterator();
            while (iterator.hasNext()) {
                ClientEntity client = iterator.next();
                String mkId = client.getMikrotikId() != null ? client.getMikrotikId().trim() : null;
                String mac = client.getMacAdresse() != null ? client.getMacAdresse().trim().toUpperCase() : null;
                String nom = client.getNom() != null ? client.getNom().trim().toLowerCase(Locale.ROOT) : null;

                boolean hasAnyIdentifier = (mkId != null && !mkId.isBlank())
                        || (mac != null && !mac.isBlank())
                        || (nom != null && !nom.isBlank());

                boolean presentOnMikrotik = false;
                if (mkId != null && !mkId.isBlank() && activeMikrotikIds.contains(mkId)) {
                    presentOnMikrotik = true;
                }
                if (!presentOnMikrotik && mac != null && !mac.isBlank() && activeMacAddresses.contains(mac)) {
                    presentOnMikrotik = true;
                }
                if (!presentOnMikrotik && (mkId == null || mkId.isBlank()) && (mac == null || mac.isBlank())
                        && nom != null && activeUsernames.contains(nom)) {
                    presentOnMikrotik = true;
                }

                if (hasAnyIdentifier && !presentOnMikrotik) {
                    if (client.getAbonnements() != null && !client.getAbonnements().isEmpty()) {
                        abonnementRepository.deleteAll(client.getAbonnements());
                        client.getAbonnements().clear();
                    }
                    clientRepository.delete(client);
                    iterator.remove();
                    deletedCount++;
                }
            }

            if (deletedCount > 0) {
                abonnementRepository.flush();
                clientRepository.flush();
            }

            Map<String, Object> resultCounts = upsertHotspotUsers(
                    users, existingClients, List.of(), 0, 0, 0);

            Map<String, Object> summary = new LinkedHashMap<>();
            summary.put("status", "SYNC_COMPLETED");
            summary.put("totalMikrotikUsers", users.size());
            summary.put("created", resultCounts.get("created"));
            summary.put("updated", resultCounts.get("updated"));
            summary.put("unchanged", resultCounts.get("skipped"));
            summary.put("deleted", deletedCount);
            return ResponseEntity.ok(summary);
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY).body(Map.of(
                    "message", "Erreur lors de la synchronisation globale avec MikroTik.",
                    "error", e.getMessage()));
        }
    }

    private Map<String, Object> upsertHotspotUsers(
            List<MikrotikHotspotUser> users,
            List<ClientEntity> existingClients,
            List<PreservedClientMeta> preservedMetas,
            int initialCreated,
            int initialUpdated,
            int initialSkipped) {

        int createdCount = initialCreated;
        int updatedCount = initialUpdated;
        int skippedCount = initialSkipped;

        for (MikrotikHotspotUser mtUser : users) {
            String cleanMac = (mtUser.macAddress() != null && !mtUser.macAddress().isBlank())
                    ? truncate(mtUser.macAddress().trim().toUpperCase(), 30)
                    : null;
            String cleanMtId = (mtUser.id() != null && !mtUser.id().isBlank())
                    ? truncate(mtUser.id().trim(), 32)
                    : null;
            ParsedIdentity identity = parseIdentityFromFields(
                    mtUser.email(), mtUser.comment(), mtUser.name(), cleanMac);

            if (cleanMac == null && cleanMtId == null
                    && (mtUser.name() == null || mtUser.name().isBlank())) {
                skippedCount++;
                continue;
            }

            ClientEntity matched = findMatchingClient(existingClients, cleanMac, cleanMtId, identity);
            String cleanEmail = normalizeNullableEmail(mtUser.email());

            if (matched != null) {
                boolean changed = false;
                if (cleanMtId != null && !cleanMtId.equals(matched.getMikrotikId())) {
                    matched.setMikrotikId(cleanMtId);
                    changed = true;
                }
                if (cleanMac != null && !cleanMac.equalsIgnoreCase(matched.getMacAdresse())) {
                    matched.setMacAdresse(cleanMac);
                    changed = true;
                }
                if (!Boolean.valueOf(mtUser.disabled()).equals(matched.getDisabled())) {
                    matched.setDisabled(mtUser.disabled());
                    changed = true;
                }
                if ((matched.getEmail() == null || matched.getEmail().isBlank())
                        && cleanEmail != null
                        && !isEmailAlreadyUsed(cleanEmail, matched.getId())) {
                    matched.setEmail(cleanEmail);
                    changed = true;
                }
                if ((matched.getTelephone() == null || matched.getTelephone().isBlank()
                        || "0".equals(matched.getTelephone()))
                        && identity.telephone() != null && !identity.telephone().isBlank()
                        && !"0".equals(identity.telephone())) {
                    matched.setTelephone(truncate(identity.telephone(), 40));
                    changed = true;
                }
                if (matched.getSourceType() == null || matched.getSourceType().isBlank()) {
                    matched.setSourceType("PROMOTEUR");
                    changed = true;
                }

                AbonnementEntity dernierAbo = findDernierAbonnement(matched);
                if (dernierAbo != null) {
                    String rawComment = mtUser.comment();
                    String normalizedComment = (rawComment != null && !rawComment.isBlank())
                            ? truncate(rawComment.trim(), 180)
                            : null;
                    LocalDateTime parsedExpiration = parseExpirationFromComment(normalizedComment);

                    boolean aboChanged = false;
                    if ((normalizedComment == null && dernierAbo.getCommentaire() != null)
                            || (normalizedComment != null && !normalizedComment.equals(dernierAbo.getCommentaire()))) {
                        dernierAbo.setCommentaire(normalizedComment);
                        aboChanged = true;
                    }
                    if ((parsedExpiration == null && dernierAbo.getExpiration() != null)
                            || (parsedExpiration != null && !parsedExpiration.equals(dernierAbo.getExpiration()))) {
                        dernierAbo.setExpiration(parsedExpiration);
                        if (parsedExpiration != null
                                && (dernierAbo.getActivation() == null
                                        || dernierAbo.getActivation().isAfter(parsedExpiration))) {
                            dernierAbo.setActivation(LocalDateTime.now());
                        }
                        aboChanged = true;
                    }
                    if (mtUser.profile() != null && !mtUser.profile().isBlank()) {
                        String normalizedProfile = truncate(normalizeProfilOffre(mtUser.profile()), 60);
                        if (!normalizedProfile.equals(dernierAbo.getProfilOffre())) {
                            dernierAbo.setProfilOffre(normalizedProfile);
                            aboChanged = true;
                        }
                    }
                    if (aboChanged) {
                        abonnementRepository.save(dernierAbo);
                        changed = true;
                    }
                }

                if (changed) {
                    clientRepository.save(matched);
                    updatedCount++;
                } else {
                    skippedCount++;
                }
            } else {
                String candidateEmail = cleanEmail;
                if (candidateEmail != null && isEmailAlreadyUsed(candidateEmail, null)) {
                    candidateEmail = null;
                }

                PreservedClientMeta preserved = findPreservedMeta(preservedMetas, cleanMac, cleanMtId, identity);
                String resolvedSourceType = "PROMOTEUR";
                Long resolvedPrestataireId = null;
                String resolvedGps = null;

                if (preserved != null) {
                    resolvedGps = preserved.positionGps();
                    if ("PRESTATAIRE".equalsIgnoreCase(preserved.sourceType())
                            && preserved.prestataireId() != null
                            && prestataireRepository.existsById(preserved.prestataireId())) {
                        resolvedSourceType = "PRESTATAIRE";
                        resolvedPrestataireId = preserved.prestataireId();
                    }
                }

                ClientEntity nouveauClient = new ClientEntity();
                nouveauClient.setNom(truncate(identity.nom(), 120));
                nouveauClient.setPrenom(truncate(identity.prenom(), 120));
                nouveauClient.setTelephone(truncate(identity.telephone(), 40));
                nouveauClient.setMacAdresse(cleanMac);
                nouveauClient.setMikrotikId(cleanMtId);
                nouveauClient.setPositionGps(resolvedGps);
                nouveauClient.setEmail(candidateEmail);
                nouveauClient.setDisabled(mtUser.disabled());
                nouveauClient.setSourceType(resolvedSourceType);
                nouveauClient.setPrestataireId(resolvedPrestataireId);

                LocalDateTime activationDate = LocalDateTime.now();
                LocalDateTime parsedExpiration = parseExpirationFromComment(mtUser.comment());
                LocalDateTime expirationDate = parsedExpiration != null
                        ? parsedExpiration
                        : activationDate.plusDays(30);
                String profilNormalise = truncate(normalizeProfilOffre(mtUser.profile()), 60);

                AbonnementEntity abonnement = new AbonnementEntity();
                abonnement.setProfilOffre(profilNormalise);
                abonnement.setActivation(activationDate);
                abonnement.setExpiration(expirationDate);
                abonnement.setPuissanceSignal(null);
                abonnement.setCommentaire(truncate(
                        (mtUser.comment() != null && !mtUser.comment().isBlank())
                                ? mtUser.comment().trim()
                                : "Import sync MikroTik",
                        180));
                nouveauClient.addAbonnement(abonnement);

                try {
                    ClientEntity saved = clientRepository.save(nouveauClient);
                    existingClients.add(saved);
                    createdCount++;
                } catch (DataIntegrityViolationException ex) {
                    nouveauClient.setEmail(null);
                    ClientEntity savedFallback = clientRepository.save(nouveauClient);
                    existingClients.add(savedFallback);
                    createdCount++;
                }
            }
        }

        Map<String, Object> counts = new HashMap<>();
        counts.put("created", createdCount);
        counts.put("updated", updatedCount);
        counts.put("skipped", skippedCount);
        return counts;
    }

    private PreservedClientMeta findPreservedMeta(
            List<PreservedClientMeta> preservedMetas,
            String cleanMac,
            String cleanMtId,
            ParsedIdentity identity) {
        if (preservedMetas == null || preservedMetas.isEmpty()) {
            return null;
        }
        for (PreservedClientMeta meta : preservedMetas) {
            if (cleanMtId != null && cleanMtId.equals(meta.mikrotikId())) {
                return meta;
            }
        }
        for (PreservedClientMeta meta : preservedMetas) {
            if (cleanMac != null && cleanMac.equalsIgnoreCase(meta.macAdresse())) {
                return meta;
            }
        }
        for (PreservedClientMeta meta : preservedMetas) {
            boolean samePhone = identity.telephone() != null
                    && !identity.telephone().isBlank()
                    && !"0".equals(identity.telephone())
                    && identity.telephone().equals(meta.telephone());
            boolean sameName = identity.nom() != null
                    && !identity.nom().isBlank()
                    && !"Client".equalsIgnoreCase(identity.nom())
                    && identity.nom().equalsIgnoreCase(meta.nom());
            if (samePhone && sameName) {
                return meta;
            }
        }
        return null;
    }

    private ClientEntity findMatchingClient(
            List<ClientEntity> existingClients,
            String cleanMac,
            String cleanMtId,
            ParsedIdentity identity) {
        if (cleanMtId != null) {
            for (ClientEntity existing : existingClients) {
                if (cleanMtId.equals(existing.getMikrotikId())) {
                    return existing;
                }
            }
        }
        if (cleanMac != null) {
            for (ClientEntity existing : existingClients) {
                if (cleanMac.equalsIgnoreCase(existing.getMacAdresse())) {
                    return existing;
                }
            }
        }
        for (ClientEntity existing : existingClients) {
            boolean samePhone = identity.telephone() != null
                    && !identity.telephone().isBlank()
                    && !"0".equals(identity.telephone())
                    && identity.telephone().equals(existing.getTelephone());
            boolean sameName = identity.nom() != null
                    && !identity.nom().isBlank()
                    && !"Client".equalsIgnoreCase(identity.nom())
                    && identity.nom().equalsIgnoreCase(existing.getNom());
            if (samePhone && sameName) {
                return existing;
            }
        }
        return null;
    }

    @GetMapping
    @PreAuthorize("hasRole('ADMIN') or hasRole('STAFF')")
    @Transactional(readOnly = true)
    public ResponseEntity<List<ClientEntity>> getAllClients() {
        return ResponseEntity.ok(clientRepository.findAllWithAbonnements());
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or hasRole('STAFF')")
    @Transactional(readOnly = true)
    public ResponseEntity<ClientEntity> getClientById(@PathVariable Long id) {
        return clientRepository.findById(id)
                .map(client -> {
                    client.getAbonnements().size();
                    return ResponseEntity.ok(client);
                })
                .orElse(ResponseEntity.notFound().build());
    }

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

        String cleanEmail = normalizeNullableEmail(clientRequest.getEmail());
        if (cleanEmail != null && isEmailAlreadyUsed(cleanEmail, null)) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("message", "Cet email est déjà utilisé par un autre client."));
        }

        String resolvedSourceType = resolveSourceType(clientRequest.getSourceType(), clientRequest.getPrestataireId());
        Long resolvedPrestataireId = resolvePrestataireId(resolvedSourceType, clientRequest.getPrestataireId());
        if ("PRESTATAIRE".equals(resolvedSourceType)
                && (resolvedPrestataireId == null || !prestataireRepository.existsById(resolvedPrestataireId))) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "Prestataire référent invalide ou manquant."));
        }

        ClientEntity nouveauClient = new ClientEntity();
        nouveauClient.setNom(truncate(clientRequest.getNom().trim(), 120));
        nouveauClient.setPrenom(truncate(clientRequest.getPrenom().trim(), 120));
        nouveauClient.setPositionGps(
                clientRequest.getPositionGps() != null && !clientRequest.getPositionGps().isBlank()
                        ? truncate(clientRequest.getPositionGps().trim(), 100)
                        : null);
        nouveauClient.setTelephone(truncate(clientRequest.getTelephone().trim(), 40));

        if (clientRequest.getMacAdresse() != null && !clientRequest.getMacAdresse().isBlank()) {
            nouveauClient.setMacAdresse(truncate(clientRequest.getMacAdresse().trim().toUpperCase(), 30));
        }
        nouveauClient.setEmail(cleanEmail);
        nouveauClient.setDisabled(false);
        nouveauClient.setSourceType(resolvedSourceType);
        nouveauClient.setPrestataireId(resolvedPrestataireId);

        LocalDateTime now = LocalDateTime.now();
        LocalDateTime activationDate = clientRequest.getActivation() != null ? clientRequest.getActivation() : now;
        LocalDateTime expirationDate = clientRequest.getExpiration() != null
                ? clientRequest.getExpiration()
                : activationDate.plusDays(30);

        String profilNormalise = truncate(normalizeProfilOffre(clientRequest.getProfilOffre()), 60);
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
        abonnement.setCommentaire(truncate(
                (clientRequest.getCommentaire() != null && !clientRequest.getCommentaire().isBlank())
                        ? clientRequest.getCommentaire().trim()
                        : formattedComment,
                180));
        nouveauClient.addAbonnement(abonnement);

        if (nouveauClient.getMacAdresse() != null && !nouveauClient.getMacAdresse().isBlank()) {
            String nomPourEmail = buildNomPourEmail(nouveauClient.getNom());
            String mikrotikEmail = truncate(phoneSuffix + "|" + nomPourEmail + "@anguissa.go", 180);

            MikrotikActionResult mtResult = mikroTikService.createHotspotUserByMac(
                    nouveauClient.getMacAdresse(),
                    profilNormalise,
                    truncate(formattedComment, 180),
                    mikrotikEmail,
                    "hotspot1");
            if (!mtResult.success()) {
                Map<String, Object> errorBody = new LinkedHashMap<>();
                errorBody.put("message", "Échec de la création de l'utilisateur sur MikroTik.");
                errorBody.put("mikrotikStatus", mtResult.statusCode());
                errorBody.put("mikrotikResponse", mtResult.responseBody());
                return ResponseEntity.status(HttpStatus.BAD_GATEWAY).body(errorBody);
            }
            if (mtResult.mikrotikId() != null && !mtResult.mikrotikId().isBlank()) {
                nouveauClient.setMikrotikId(truncate(mtResult.mikrotikId().trim(), 32));
            }
        }

        try {
            ClientEntity savedClient = clientRepository.save(nouveauClient);
            savedClient.getAbonnements().size();
            return ResponseEntity.status(HttpStatus.CREATED).body(savedClient);
        } catch (DataIntegrityViolationException ex) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("message", "Conflit de données (email ou contrainte unique)."));
        }
    }

    @PostMapping("/sync-login")
    @Transactional
    public ResponseEntity<?> syncFromMikroTikLogin(@RequestBody MikroTikLoginSyncRequest req) {
        String cleanMac = (req.getMacAdresse() != null && !req.getMacAdresse().isBlank())
                ? truncate(req.getMacAdresse().trim().toUpperCase(), 30)
                : null;
        String cleanMikrotikId = (req.getMikrotikId() != null && !req.getMikrotikId().isBlank())
                ? truncate(req.getMikrotikId().trim(), 32)
                : null;

        if (cleanMac == null && cleanMikrotikId == null
                && (req.getUsername() == null || req.getUsername().isBlank())) {
            return ResponseEntity.badRequest().body("Identifiant MikroTik manquant.");
        }

        boolean resolvedDisabled = req.getDisabled() != null ? req.getDisabled() : false;

        List<ClientEntity> existants = clientRepository.findAllWithAbonnements();
        for (ClientEntity existing : existants) {
            boolean sameMac = cleanMac != null && cleanMac.equalsIgnoreCase(existing.getMacAdresse());
            boolean sameMtId = cleanMikrotikId != null && cleanMikrotikId.equals(existing.getMikrotikId());
            if (sameMac || sameMtId) {
                boolean updated = false;
                if ((existing.getMikrotikId() == null || existing.getMikrotikId().isBlank())
                        && cleanMikrotikId != null) {
                    existing.setMikrotikId(cleanMikrotikId);
                    updated = true;
                }
                if (cleanMac != null && (existing.getMacAdresse() == null || existing.getMacAdresse().isBlank())) {
                    existing.setMacAdresse(cleanMac);
                    updated = true;
                }
                if (req.getDisabled() != null && !req.getDisabled().equals(existing.getDisabled())) {
                    existing.setDisabled(req.getDisabled());
                    updated = true;
                }
                if (updated) {
                    clientRepository.save(existing);
                }
                return ResponseEntity.ok(Map.of(
                        "status", "ALREADY_EXISTS",
                        "clientId", existing.getId(),
                        "disabled", existing.getDisabled()));
            }
        }

        ParsedIdentity identity = parseIdentityFromFields(
                req.getEmail(), req.getCommentaire(), req.getUsername(), cleanMac);

        String candidateEmail = normalizeNullableEmail(req.getEmail());
        if (candidateEmail != null && isEmailAlreadyUsed(candidateEmail, null)) {
            candidateEmail = null;
        }

        ClientEntity nouveauClient = new ClientEntity();
        nouveauClient.setNom(truncate(identity.nom(), 120));
        nouveauClient.setPrenom(truncate(identity.prenom(), 120));
        nouveauClient.setTelephone(truncate(identity.telephone(), 40));
        nouveauClient.setMacAdresse(cleanMac);
        nouveauClient.setMikrotikId(cleanMikrotikId);
        nouveauClient.setPositionGps(null);
        nouveauClient.setEmail(candidateEmail);
        nouveauClient.setDisabled(resolvedDisabled);
        nouveauClient.setSourceType("PROMOTEUR");
        nouveauClient.setPrestataireId(null);

        LocalDateTime activationDate = LocalDateTime.now();
        LocalDateTime parsedExpiration = parseExpirationFromComment(req.getCommentaire());
        LocalDateTime expirationDate = parsedExpiration != null
                ? parsedExpiration
                : activationDate.plusDays(30);
        String profilNormalise = truncate(normalizeProfilOffre(req.getProfilOffre()), 60);

        AbonnementEntity abonnement = new AbonnementEntity();
        abonnement.setProfilOffre(profilNormalise);
        abonnement.setActivation(activationDate);
        abonnement.setExpiration(expirationDate);
        abonnement.setPuissanceSignal(null);
        abonnement.setCommentaire(truncate(
                (req.getCommentaire() != null && !req.getCommentaire().isBlank())
                        ? req.getCommentaire().trim()
                        : "Sync auto 1er login MikroTik",
                180));
        nouveauClient.addAbonnement(abonnement);

        try {
            ClientEntity saved = clientRepository.save(nouveauClient);
            saved.getAbonnements().size();
            return ResponseEntity.status(HttpStatus.CREATED).body(saved);
        } catch (DataIntegrityViolationException ex) {
            nouveauClient.setEmail(null);
            ClientEntity savedFallback = clientRepository.save(nouveauClient);
            savedFallback.getAbonnements().size();
            return ResponseEntity.status(HttpStatus.CREATED).body(savedFallback);
        }
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or hasRole('STAFF')")
    @Transactional
    public ResponseEntity<?> updateClient(
            @PathVariable Long id,
            @RequestBody UpdateClientRequest clientRequest) {

        return clientRepository.findById(id)
                .map(existingClient -> {
                    if (clientRequest.getNom() != null && !clientRequest.getNom().isBlank()) {
                        existingClient.setNom(truncate(clientRequest.getNom().trim(), 120));
                    }
                    if (clientRequest.getPrenom() != null && !clientRequest.getPrenom().isBlank()) {
                        existingClient.setPrenom(truncate(clientRequest.getPrenom().trim(), 120));
                    }
                    if (clientRequest.getPositionGps() != null) {
                        String gpsTrimmed = clientRequest.getPositionGps().trim();
                        existingClient.setPositionGps(gpsTrimmed.isEmpty() ? null : truncate(gpsTrimmed, 100));
                    }
                    if (clientRequest.getTelephone() != null && !clientRequest.getTelephone().isBlank()) {
                        existingClient.setTelephone(truncate(clientRequest.getTelephone().trim(), 40));
                    }
                    if (clientRequest.getMacAdresse() != null) {
                        String macTrimmed = clientRequest.getMacAdresse().trim();
                        existingClient
                                .setMacAdresse(macTrimmed.isEmpty() ? null : truncate(macTrimmed.toUpperCase(), 30));
                    }
                    if (clientRequest.getEmail() != null) {
                        String emailNormalized = normalizeNullableEmail(clientRequest.getEmail());
                        if (emailNormalized != null && isEmailAlreadyUsed(emailNormalized, existingClient.getId())) {
                            return ResponseEntity.status(HttpStatus.CONFLICT)
                                    .body(Map.of("message", "Cet email est déjà utilisé par un autre client."));
                        }
                        existingClient.setEmail(emailNormalized);
                    }
                    if (clientRequest.getSourceType() != null || clientRequest.getPrestataireId() != null) {
                        String requestedSource = clientRequest.getSourceType() != null
                                ? clientRequest.getSourceType()
                                : existingClient.getSourceType();
                        Long requestedPrestataire = clientRequest.getPrestataireId() != null
                                ? clientRequest.getPrestataireId()
                                : existingClient.getPrestataireId();
                        String resolvedSource = resolveSourceType(requestedSource, requestedPrestataire);
                        Long resolvedPrestataire = resolvePrestataireId(resolvedSource, requestedPrestataire);
                        if ("PRESTATAIRE".equals(resolvedSource)
                                && (resolvedPrestataire == null
                                        || !prestataireRepository.existsById(resolvedPrestataire))) {
                            return ResponseEntity.badRequest()
                                    .body(Map.of("message", "Prestataire référent invalide ou manquant."));
                        }
                        existingClient.setSourceType(resolvedSource);
                        existingClient.setPrestataireId(resolvedPrestataire);
                    }

                    existingClient.getAbonnements().size();

                    if (clientRequest.getPuissanceSignal() != null) {
                        AbonnementEntity dernierAbo = findDernierAbonnement(existingClient);
                        if (dernierAbo != null) {
                            dernierAbo.setPuissanceSignal(clientRequest.getPuissanceSignal());
                            abonnementRepository.save(dernierAbo);
                        }
                    }

                    try {
                        ClientEntity updatedClient = clientRepository.save(existingClient);
                        updatedClient.getAbonnements().size();
                        return ResponseEntity.ok(updatedClient);
                    } catch (DataIntegrityViolationException ex) {
                        return ResponseEntity.status(HttpStatus.CONFLICT)
                                .body(Map.of("message", "Conflit de données lors de la mise à jour."));
                    }
                })
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public ResponseEntity<?> deleteClient(@PathVariable Long id) {
        if (!clientRepository.existsById(id)) {
            return ResponseEntity.notFound().build();
        }
        clientRepository.deleteById(id);
        return ResponseEntity.ok().body("Client supprimé avec succès.");
    }

    @PostMapping("/{clientId}/desactiver")
    @PreAuthorize("hasRole('ADMIN') or hasRole('STAFF')")
    @Transactional
    public ResponseEntity<?> desactiverClient(@PathVariable Long clientId) {
        return clientRepository.findById(clientId)
                .map(client -> {
                    String idMikrotik = client.getMikrotikId();
                    if (idMikrotik == null || idMikrotik.isBlank()) {
                        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                                .body(Map.of(
                                        "message", "Aucun idMikrotik enregistré en base pour ce client.",
                                        "clientId", clientId));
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

                    client.setDisabled(true);
                    clientRepository.save(client);

                    return ResponseEntity.ok(Map.of(
                            "status", "SUSPENDED",
                            "clientId", clientId,
                            "mikrotikId", result.mikrotikId(),
                            "mikrotikStatus", result.statusCode(),
                            "mikrotikEnabled", false,
                            "disabled", true));
                })
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PostMapping("/{clientId}/activer")
    @PreAuthorize("hasRole('ADMIN') or hasRole('STAFF')")
    @Transactional
    public ResponseEntity<?> activerClient(@PathVariable Long clientId) {
        return clientRepository.findById(clientId)
                .map(client -> {
                    String idMikrotik = client.getMikrotikId();
                    if (idMikrotik == null || idMikrotik.isBlank()) {
                        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                                .body(Map.of(
                                        "message", "Aucun idMikrotik enregistré en base pour ce client.",
                                        "clientId", clientId));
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

                    client.setDisabled(false);
                    clientRepository.save(client);

                    return ResponseEntity.ok(Map.of(
                            "status", "ACTIVE",
                            "clientId", clientId,
                            "mikrotikId", result.mikrotikId(),
                            "mikrotikStatus", result.statusCode(),
                            "mikrotikEnabled", true,
                            "disabled", false));
                })
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    private String resolveSourceType(String rawSourceType, Long prestataireId) {
        if ("PRESTATAIRE".equalsIgnoreCase(rawSourceType)) {
            return "PRESTATAIRE";
        }
        if (rawSourceType == null && prestataireId != null) {
            return "PRESTATAIRE";
        }
        return "PROMOTEUR";
    }

    private Long resolvePrestataireId(String resolvedSourceType, Long prestataireId) {
        return "PRESTATAIRE".equals(resolvedSourceType) ? prestataireId : null;
    }

    private LocalDateTime parseExpirationFromComment(String comment) {
        if (comment == null || comment.isBlank()) {
            return null;
        }
        String beforePipe = comment.split("\\|", 2)[0].trim();
        List<String> candidates = new ArrayList<>();
        candidates.add(beforePipe);
        if (beforePipe.length() >= 19) {
            candidates.add(beforePipe.substring(0, 19).trim());
        }
        int lastDash = beforePipe.lastIndexOf('-');
        if (lastDash > 10) {
            candidates.add(beforePipe.substring(0, lastDash).trim());
        }

        for (String candidate : candidates) {
            for (DateTimeFormatter fmt : COMMENT_EXPIRATION_FORMATTERS) {
                try {
                    return LocalDateTime.parse(candidate, fmt);
                } catch (Exception ignored) {
                }
            }
        }
        return null;
    }

    private AbonnementEntity findDernierAbonnement(ClientEntity client) {
        List<AbonnementEntity> abos = client.getAbonnements();
        if (abos == null || abos.isEmpty()) {
            return null;
        }
        return abos.stream()
                .max(Comparator.comparing(
                        (AbonnementEntity a) -> a.getExpiration() != null
                                ? a.getExpiration()
                                : (a.getActivation() != null ? a.getActivation() : a.getDateCreation()),
                        Comparator.nullsFirst(Comparator.naturalOrder())))
                .orElse(abos.get(abos.size() - 1));
    }

    private String normalizeNullableEmail(String email) {
        if (email == null || email.isBlank()) {
            return null;
        }
        String trimmed = email.trim();
        int pipeIndex = trimmed.indexOf('|');
        if (pipeIndex >= 0) {
            trimmed = trimmed.substring(pipeIndex + 1).trim();
        }
        if (trimmed.isBlank()) {
            return null;
        }
        return truncate(trimmed, 180);
    }

    private boolean isEmailAlreadyUsed(String email, Long excludeClientId) {
        return clientRepository.findAll().stream()
                .anyMatch(c -> c.getEmail() != null
                        && c.getEmail().equalsIgnoreCase(email)
                        && (excludeClientId == null || !c.getId().equals(excludeClientId)));
    }

    private String truncate(String value, int maxLen) {
        if (value == null || value.length() <= maxLen) {
            return value;
        }
        return value.substring(0, maxLen);
    }

    private record ParsedIdentity(String nom, String prenom, String telephone) {
    }

    private ParsedIdentity parseIdentityFromFields(String email, String comment, String username, String mac) {
        String extractedPhone = null;
        String extractedName = null;

        if (email != null && email.contains("|")) {
            String left = email.split("@", 2)[0];
            String[] parts = left.split("\\|", 2);
            if (!parts[0].isBlank()) {
                extractedPhone = parts[0].trim();
            }
            if (parts.length > 1 && !parts[1].isBlank()) {
                extractedName = parts[1].trim();
            }
        }

        if ((extractedPhone == null || extractedName == null) && comment != null && comment.contains("|")) {
            String[] parts = comment.split("\\|", 2);
            if (extractedName == null && parts.length > 1 && !parts[1].isBlank()) {
                extractedName = parts[1].trim();
            }
            if (extractedPhone == null) {
                String beforePipe = parts[0];
                int dashIdx = beforePipe.lastIndexOf('-');
                if (dashIdx >= 0 && dashIdx + 1 < beforePipe.length()) {
                    extractedPhone = beforePipe.substring(dashIdx + 1).trim();
                }
            }
        }

        String finalNom = (extractedName != null && !extractedName.isBlank())
                ? extractedName
                : ((username != null && !username.isBlank()) ? username.trim() : "Client");
        String finalPrenom = "MikroTik";
        String finalPhone = (extractedPhone != null && !extractedPhone.isBlank())
                ? extractedPhone
                : ((mac != null && !mac.isBlank()) ? mac.replace(":", "") : "0");

        return new ParsedIdentity(finalNom, finalPrenom, finalPhone);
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
        return client.getNom() != null ? client.getNom().trim() : "";
    }
}