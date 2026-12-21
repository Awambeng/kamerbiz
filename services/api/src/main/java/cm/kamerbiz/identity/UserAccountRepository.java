package cm.kamerbiz.identity;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserAccountRepository extends JpaRepository<UserAccount, UUID> {
  @org.springframework.data.jpa.repository.Modifying
  @org.springframework.data.jpa.repository.Query(
      value =
          """
          insert into user_account(id,identity_issuer,identity_subject,created_at,updated_at)
          values(gen_random_uuid(),:issuer,:subject,now(),now())
          on conflict(identity_issuer,identity_subject) do nothing
          """,
      nativeQuery = true)
  void ensureExists(String issuer, String subject);

  @org.springframework.data.jpa.repository.Query(
      value = "select id from user_account where id=:id for update",
      nativeQuery = true)
  UUID lockWorkspace(UUID id);

  Optional<UserAccount> findByIdentityIssuerAndIdentitySubject(
      String identityIssuer, String identitySubject);
}
