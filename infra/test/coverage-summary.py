#!/usr/bin/env python3
"""Print measured JaCoCo coverage, including business application services.

SQL triggers are exercised by integration tests but are not measured by JaCoCo.
"""

from pathlib import Path
import xml.etree.ElementTree as ET


report = Path("services/api/target/site/jacoco/jacoco.xml")
root = ET.parse(report).getroot()


def counter(element, kind):
    value = element.find(f"counter[@type='{kind}']")
    if value is None:
        return 0, 0
    return int(value.attrib["covered"]), int(value.attrib["missed"])


def percentage(covered, missed):
    total = covered + missed
    return f"{covered}/{total} ({100 * covered / total:.2f}%)" if total else "not measured"


for kind in ("LINE", "BRANCH"):
    print(f"All Java {kind.lower()}: {percentage(*counter(root, kind))}")

covered_services = missed_services = 0
for package in root.findall("package"):
    for service in package.findall("class"):
        name = service.attrib["name"]
        if not name.endswith("Service"):
            continue
        covered, missed = counter(service, "LINE")
        covered_services += covered
        missed_services += missed
        print(f"Service {name}: {percentage(covered, missed)} lines")

print(f"Application service Java lines: {percentage(covered_services, missed_services)}")
print("Database trigger coverage is outside JaCoCo; review the financial integration assertions.")
