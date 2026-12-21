package cm.kamerbiz.identity;

import org.springframework.mail.*;

/** Safe operational categories only; never persist SMTP replies, addresses or credentials. */
public final class MailFailure {
  private MailFailure() {}

  public static String kind(MailException failure) {
    if (failure instanceof MailAuthenticationException) return "AUTHENTICATION";
    if (failure instanceof MailParseException) return "CONFIGURATION";
    return "TRANSPORT";
  }
}
