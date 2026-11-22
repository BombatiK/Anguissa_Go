package com.anguissago.staffapi.controller;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.anguissago.staffapi.models.ClientEntity;
import com.anguissago.staffapi.repository.AbonnementRepository;
import com.anguissago.staffapi.repository.ClientRepository;
import com.anguissago.staffapi.service.MikroTikService;
import com.anguissago.staffapi.service.MikroTikService.MikrotikActionResult;

@RestController
@RequestMapping("/api/clients")
@CrossOrigin(origins = "*", maxAge = 3600)
public class ClientController {

    private final ClientRepository clientRepository;
    private final AbonnementRepository abonnementRepository;
    private final MikroTikService mikroTikService;

    public ClientController(
            ClientRepository clientRepository,
            AbonnementRepository abonnementRepository,
            MikroTikService mikroTikService) {
        this.clientRepository = clientRepository;
        this.abonnementRepository = abonnementRepository;
        this.mikroTikService = mikroTikService;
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

    // 3. Créer un client
    @PostMapping
    @PreAuthorize("hasRole('ADMIN') or hasRole('STAFF')")
    public ResponseEntity<?> createClient(@RequestBody ClientEntity clientRequest) {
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
    }}