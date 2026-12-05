package com.anguissago.staffapi.config;

import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import com.anguissago.staffapi.models.ERole;
import com.anguissago.staffapi.models.RoleEntity;
import com.anguissago.staffapi.repository.RoleRepository;

@Configuration
public class RoleInitializerConfig {

    @Bean
    CommandLineRunner initRoles(RoleRepository roleRepository) {
        return args -> {
            for (ERole role : ERole.values()) {
                if (roleRepository.findByName(role).isEmpty()) {
                    roleRepository.save(new RoleEntity(role));
                }
            }
        };
    }
}