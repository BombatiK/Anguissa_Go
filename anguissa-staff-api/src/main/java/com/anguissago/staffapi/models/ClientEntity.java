package com.anguissago.staffapi.models;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

import com.fasterxml.jackson.annotation.JsonManagedReference;
import com.fasterxml.jackson.annotation.JsonProperty;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;

@Entity
@Table(name = "CLIENT")
public class ClientEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "ID")
    private Long id;

    @Column(name = "NOM", length = 120)
    private String nom;

    @Column(name = "PRENOM", length = 120)
    private String prenom;

    @Column(name = "TELEPHONE", length = 40)
    private String telephone;

    @Column(name = "MAC_ADRESSE", length = 30)
    private String macAdresse;

    @Column(name = "MIKROTIK_ID", length = 32)
    private String mikrotikId;

    @Column(name = "EMAIL", length = 180, unique = true)
    private String email;

    @Column(name = "POSITION_GPS", length = 100)
    private String positionGps;

    @JsonProperty("disabled")
    @Column(name = "DISABLED", nullable = false)
    private Boolean disabled = false;

    @Column(name = "DATE_CREATION", updatable = false)
    private LocalDateTime dateCreation;

    @Column(name = "DATE_MISE_A_JOUR")
    private LocalDateTime dateMiseAJour;

    @OneToMany(
            mappedBy = "client",
            cascade = CascadeType.ALL,
            orphanRemoval = true,
            fetch = FetchType.LAZY
    )
    @JsonManagedReference
    private List<AbonnementEntity> abonnements = new ArrayList<>();

    @PrePersist
    protected void onCreate() {
        LocalDateTime now = LocalDateTime.now();
        if (this.dateCreation == null) {
            this.dateCreation = now;
        }
        this.dateMiseAJour = now;
        if (this.disabled == null) {
            this.disabled = false;
        }
    }

    @PreUpdate
    protected void onUpdate() {
        this.dateMiseAJour = LocalDateTime.now();
        if (this.disabled == null) {
            this.disabled = false;
        }
    }

    public void addAbonnement(AbonnementEntity abonnement) {
        if (abonnement == null) {
            return;
        }
        abonnement.setClient(this);
        this.abonnements.add(abonnement);
    }

    public void removeAbonnement(AbonnementEntity abonnement) {
        if (abonnement == null) {
            return;
        }
        abonnement.setClient(null);
        this.abonnements.remove(abonnement);
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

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

    public String getMikrotikId() {
        return mikrotikId;
    }

    public void setMikrotikId(String mikrotikId) {
        this.mikrotikId = mikrotikId;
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

    public Boolean getDisabled() {
        return disabled != null ? disabled : false;
    }

    public void setDisabled(Boolean disabled) {
        this.disabled = (disabled != null) ? disabled : false;
    }

    public LocalDateTime getDateCreation() {
        return dateCreation;
    }

    public void setDateCreation(LocalDateTime dateCreation) {
        this.dateCreation = dateCreation;
    }

    public LocalDateTime getDateMiseAJour() {
        return dateMiseAJour;
    }

    public void setDateMiseAJour(LocalDateTime dateMiseAJour) {
        this.dateMiseAJour = dateMiseAJour;
    }

    public List<AbonnementEntity> getAbonnements() {
        return abonnements;
    }

    public void setAbonnements(List<AbonnementEntity> abonnements) {
        this.abonnements.clear();
        if (abonnements != null) {
            for (AbonnementEntity abo : abonnements) {
                addAbonnement(abo);
            }
        }
    }
}