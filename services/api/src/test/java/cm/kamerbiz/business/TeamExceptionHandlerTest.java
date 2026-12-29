package cm.kamerbiz.business;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

class TeamExceptionHandlerTest {
  private final TeamExceptionHandler handler = new TeamExceptionHandler();

  @Test
  void returnsDistinctCodesForAgentAndEmailRefusals() {
    var agent =
        handler.handleStatus(new ResponseStatusException(HttpStatus.FORBIDDEN, "AGENT_ACCOUNT"));
    var email =
        handler.handleStatus(
            new ResponseStatusException(HttpStatus.FORBIDDEN, "VERIFIED_EMAIL_REQUIRED"));

    assertThat(agent.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    assertThat(agent.getBody()).isNotNull();
    assertThat(agent.getBody().status()).isEqualTo(403);
    assertThat(agent.getBody().code()).isEqualTo("AGENT_ACCOUNT");
    assertThat(email.getBody()).isNotNull();
    assertThat(email.getBody().code()).isEqualTo("VERIFIED_EMAIL_REQUIRED");
  }

  @Test
  void fallsBackToTheStatusWhenNoReasonIsGiven() {
    var response = handler.handleStatus(new ResponseStatusException(HttpStatus.NOT_FOUND));

    assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    assertThat(response.getBody()).isNotNull();
    assertThat(response.getBody().code()).isEqualTo("NOT_FOUND");
  }
}
