package com.anguissago.staffapi.service;

import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.anguissago.staffapi.dto.ClientProspecteRequest;
import com.anguissago.staffapi.dto.ClientProspecteResponse;
import com.anguissago.staffapi.models.ClientProspecteEntity;
import com.anguissago.staffapi.models.EStatutProspection;
import com.anguissago.staffapi.repository.ClientProspecteRepository;

@Service
@Transactional
public class ClientProspecteService {

    private final ClientProspecteRepository repository;

    public ClientProspecteService(ClientProspecteRepository repository) {
        this.repository = repository;
    }

    @Transactional(readOnly = true)
    public List<ClientProspecteResponse> lister(EStatutProspection statut, String recherche) {
        String q = recherche == null ? "" : recherche.trim();
        List<ClientProspecteEntity> resultats = (statut == null && q.isEmpty())
                ? repository.findAllByOrderByDateProspectionDescIdDesc()
                : repository.rechercher(statut, q);
        return resultats.stream().map(ClientProspecteResponse::fromEntity).toList();
    }

    public ClientProspecteResponse creer(ClientProspecteRequest request) {
        ClientProspecteEntity entity = new ClientProspecteEntity();
        appliquerDonnees(entity, request);
        if (entity.getStatutProspection() == null) {
            entity.setStatutProspection(EStatutProspection.NOUVEAU);
        }
        ClientProspecteEntity saved = repository.save(entity);
        return ClientProspecteResponse.fromEntity(saved);
    }

    public ClientProspecteResponse modifier(Long id, ClientProspecteRequest request) {
        ClientProspecteEntity entity = trouverEntity(id);
        appliquerDonnees(entity, request);
        ClientProspecteEntity saved = repository.save(entity);
        return ClientProspecteResponse.fromEntity(saved);
    }

    public void supprimer(Long id) {
        ClientProspecteEntity entity = trouverEntity(id);
        repository.delete(entity);
    }

    private ClientProspecteEntity trouverEntity(Long id) {
        return repository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Client prospecté introuvable (id=" + id + ")"
                ));
    }

    private void appliquerDonnees(ClientProspecteEntity entity, ClientProspecteRequest request) {
        entity.setNom(request.nom().trim());
        entity.setPrenom(request.prenom().trim());
        entity.setTelephone(request.telephone().trim());
        entity.setEmail(nettoyerOptionnel(request.email()));
        entity.setMacAdresse(nettoyerOptionnel(request.macAdresse()));
        entity.setPositionGps(nettoyerOptionnel(request.positionGps()));
        if (request.statutProspection() != null) {
            entity.setStatutProspection(request.statutProspection());
        }
        entity.setCommentaire(nettoyerOptionnel(request.commentaire()));
    }

    private String nettoyerOptionnel(String valeur) {
        if (valeur == null) {
            return null;
        }
        String trimmed = valeur.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
