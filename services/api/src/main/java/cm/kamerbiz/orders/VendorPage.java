package cm.kamerbiz.orders;

import java.util.List;
import java.util.Locale;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

public record VendorPage<T>(List<T> entries, boolean hasNext) {
  static String search(String value) {
    String term = value.strip();
    if (term.length() > 100) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    return term.toLowerCase(Locale.ROOT);
  }

  static PageRequest request(int page) {
    if (page < 0 || page > 1_000_000) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    return PageRequest.of(page, 25);
  }
}
