package cm.kamerbiz.business;

import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.server.ResponseStatusException;

@RestControllerAdvice(assignableTypes = TeamController.class)
class TeamExceptionHandler {
  @ExceptionHandler(ResponseStatusException.class)
  ResponseEntity<TeamApiError> handleStatus(ResponseStatusException exception) {
    HttpStatusCode status = exception.getStatusCode();
    String reason = exception.getReason();
    String code;
    if (reason != null && !reason.isBlank()) {
      code = reason;
    } else {
      HttpStatus knownStatus = HttpStatus.resolve(status.value());
      code = knownStatus == null ? "TEAM_REQUEST_FAILED" : knownStatus.name();
    }
    return ResponseEntity.status(status).body(new TeamApiError(status.value(), code));
  }

  record TeamApiError(int status, String code) {}
}
