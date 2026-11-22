package com.anguissago.staffapi.models;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

import org.hibernate.annotations.CreationTimestamp;

import com.fasterxml.jackson.annotation.JsonManagedReference;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

@Entity
@Table(name = "CLIENT", uniqueConstraints = {
        @UniqueConstraint(name = "UK_CLIENT_EMAIL", columnNames = "EMAIL")
})
public class ClientEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "ID", columnDefinition = "NUMBER")
    private Long id;

    @Column(name = "ID_MIKROTIK", length = 32)
    private String mikrotikId;

    @Column(name = "NOM", nullable = false, length = 120, columnDefinition = "VARCHAR2(120)")
    private String nom;

    @Column(name = "MAC_ADRESSE", length = 30, columnDefinition = "VARCHAR2(30)")
    private String macAdresse;

    @Column(name = "PRENOM", nullable = false, length = 120, columnDefinition = "VARCHAR2(120)")
    private String prenom;

    @Column(name = "POSITION_GPS", length = 100, columnDefinition = "VARCHAR2(100)")
    private String positionGps;

    @Column(name = "EMAIL", length = 180, columnDefinition = "VARCHAR2(180)")
    private String email;

    @Column(name = "TELEPHONE", nullable = false, length = 40, columnDefinition = "VARCHAR2(40)")
    private String telephone;

    @CreationTimestamp
    @Column(name = "CREATED_AT", nullable = false, updatable = false, columnDefinition = "TIMESTAMP")
    private LocalDateTime createdAt;

    @OneToMany(mappedBy = "client", cascade = CascadeType.ALL, orphanRemoval = true)
    @JsonManagedReference
    private List<AbonnementEntity> abonnements = new ArrayList<>();

    public ClientEntity() {
    }

    public void addAbonnement(AbonnementEntity abonnement) {
        abonnements.add(abonnement);
        abonnement.setClient(this);
    }

    public void removeAbonnement(AbonnementEntity abonnement) {
        abonnements.remove(abonnement);
        abonnement.setClient(null);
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

    public String getPositionGps() {
        return positionGps;
    }

    public void setPositionGps(String positionGps) {
        this.positionGps = positionGps;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getTelephone() {
        return telephone;
    }

    public void setTelephone(String telephone) {
        this.telephone = telephone;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public List<AbonnementEntity> getAbonnements() {
        return abonnements;
    }

    public void setAbonnements(List<AbonnementEntity> abonnements) {
        this.abonnements = abonnements;
    }

    /**
     * @return String return the macAdresse
     */
    public String getMacAdresse() {
        return macAdresse;
    }

    /**
     * @param macAdresse the macAdresse to set
     */
    public void setMacAdresse(String macAdresse) {
        this.macAdresse = macAdresse;
    }


    /**
     * @return String return the mikrotikId
     */
    public String getMikrotikId() {
        return mikrotikId;
    }

    /**
     * @param mikrotikId the mikrotikId to set
     */
    public void setMikrotikId(String mikrotikId) {
        this.mikrotikId = mikrotikId;
    }

}