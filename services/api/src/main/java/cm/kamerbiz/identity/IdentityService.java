package cm.kamerbiz.identity;

import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class IdentityService {
  private final UserAccountRepository userAccountRepository;

  private final UserPlatformRoleRepository roles;

  public boolean isAgent(UserAccount user) {
    return roles.existsByUser_IdAndRole(user.getId(), PlatformRole.AGENT);
  }

  public void lockWorkspace(java.util.UUID id) {
    userAccountRepository.lockWorkspace(id);
  }

  public boolean isPlatformAdmin(UserAccount user) {
    return roles.existsByUser_IdAndRole(user.getId(), PlatformRole.PLATFORM_ADMIN);
  }

  public IdentityService(
      UserAccountRepository userAccountRepository, UserPlatformRoleRepository roles) {
    this.roles = roles;
    this.userAccountRepository = userAccountRepository;
  }

  @Transactional
  public UserAccount synchronize(Jwt jwt) {
    String issuer = jwt.getIssuer().toString();
    String subject = jwt.getSubject();
    if (subject == null || subject.isBlank()) {
      throw new IllegalArgumentException("The access token has no stable identity.");
    }

    UserAccount account =
        userAccountRepository
            .findByIdentityIssuerAndIdentitySubject(issuer, subject)
            .orElseGet(() -> {
              userAccountRepository.ensureExists(issuer, subject);
              return userAccountRepository
                  .findByIdentityIssuerAndIdentitySubject(issuer, subject)
                  .orElseThrow();
            });
    account.requireActive();

    String email = firstNonBlank(jwt.getClaimAsString("email"), account.getEmail());
    String displayName =
        firstNonBlank(
            firstNonBlank(jwt.getClaimAsString("name"), jwt.getClaimAsString("preferred_username")),
            account.getDisplayName());
    Boolean emailVerifiedClaim = jwt.getClaim("email_verified");
    account.updateProfile(
        email,
        displayName,
        emailVerifiedClaim != null
            ? emailVerifiedClaim
            : (java.util.Objects.equals(email, account.getEmail()) && account.isEmailVerified()));
    return userAccountRepository.save(account);
  }

  private String firstNonBlank(String first, String second) {
    if (first != null && !first.isBlank()) {
      return first;
    }
    return second;
  }
}
