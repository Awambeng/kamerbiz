<#macro content>
  <#if client?? && client.baseUrl?has_content>
    <div class="kb-auth-footer">
      <a href="${client.baseUrl}">${msg("backToKamerbiz")}</a>
    </div>
  </#if>
</#macro>
