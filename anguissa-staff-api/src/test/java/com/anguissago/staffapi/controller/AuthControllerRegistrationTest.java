package com.anguissago.staffapi.controller;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Optional;
import java.util.Set;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;

import com.fasterxml.jackson.databind.ObjectMapper;

import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import com.anguissago.staffapi.models.ERole;
import com.anguissago.staffapi.models.RoleEntity;
import com.anguissago.staffapi.models.UserEntity;
import com.anguissago.staffapi.repository.RoleRepository;
import com.anguissago.staffapi.repository.UserRepository;
import com.anguissago.staffapi.security.JwtUtils;

@ExtendWith(MockitoExtension.class)
class AuthControllerRegistrationTest {

    @Mock
    private AuthenticationManager authenticationManager;

    @Mock
    private UserRepository userRepository;

    @Mock
    private RoleRepository roleRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    @Mock
    private JwtUtils jwtUtils;

    @InjectMocks
    private AuthController authController;

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void anonymousRegistrationCannotAssignRequestedPrivilegedRoles() {
        RoleEntity defaultRole = new RoleEntity(ERole.ROLE_USER);
        when(roleRepository.findByName(ERole.ROLE_USER)).thenReturn(Optional.of(defaultRole));

        SignupRequest request = new SignupRequest();
        request.setUsername("external-user");
        request.setPassword("password");
        request.setRoles(Set.of("ROLE_SUPER_ADMIN"));

        authController.registerUser(request);

        ArgumentCaptor<UserEntity> savedUser = ArgumentCaptor.forClass(UserEntity.class);
        verify(userRepository).save(savedUser.capture());
        assertEquals(Set.of(defaultRole), savedUser.getValue().getRoles());
    }

    @Test
    void adminCannotAssignSuperAdminRole() {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(
                        "admin",
                        null,
                        List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))));
        SignupRequest request = new SignupRequest();
        request.setUsername("new-user");
        request.setPassword("password");
        request.setRoles(Set.of("ROLE_SUPER_ADMIN"));

        assertThrows(AccessDeniedException.class, () -> authController.registerUser(request));
        verify(userRepository, never()).save(any(UserEntity.class));
    }

    @Test
    void userPasswordIsNotSerialized() throws Exception {
        UserEntity user = new UserEntity("staff", "password-hash", Set.of());

        String json = new ObjectMapper().writeValueAsString(user);
        assertFalse(new ObjectMapper().readTree(json).has("password"));
    }
}
