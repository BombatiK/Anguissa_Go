package com.anguissago.staffapi.controller;

import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.anguissago.staffapi.dto.ClientProspecteRequest;
import com.anguissago.staffapi.dto.ClientProspecteResponse;
import com.anguissago.staffapi.models.EStatutProspection;
import com.anguissago.staffapi.service.ClientProspecteService;

@RestController
@RequestMapping("/api/prospects")
public class ClientProspecteController {

    private final ClientProspecteService service;

    public ClientProspecteController(ClientProspecteService service) {
        this.service = service;
    }

    @GetMapping
    public List<ClientProspecteResponse> lister(
            @RequestParam(required = false) EStatutProspection statut,
            @RequestParam(required = false) String q
    ) {
        return service.lister(statut, q);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ClientProspecteResponse creer(@Valid @RequestBody ClientProspecteRequest request) {
        return service.creer(request);
    }

    @PutMapping("/{id}")
    public ClientProspecteResponse modifier(
            @PathVariable Long id,
            @Valid @RequestBody ClientProspecteRequest request
    ) {
        return service.modifier(id, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void supprimer(@PathVariable Long id) {
        service.supprimer(id);
    }
}