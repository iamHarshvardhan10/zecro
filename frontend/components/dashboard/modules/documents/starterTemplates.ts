import type { DocumentCategory, PageSettings, TemplateField } from "@/types/documents";

// Starting designs offered when an organization creates a template. They are copied into the
// organization's own template, which it then restyles freely. Fields in [brackets] are filled in
// when a document is made from the template; org.*, sender.* and today are filled automatically.

export type StarterTemplate = {
  id: string;
  name: string;
  description: string;
  category: DocumentCategory;
  page: PageSettings;
  header: string;
  content: string;
  footer: string;
  fields: TemplateField[];
};

const f = (key: string, label: string) => `<span data-field="${key}" data-label="${label}">[${label}]</span>`;
const field = (key: string, label: string, type: TemplateField["type"] = "text", defaultValue = ""): TemplateField => ({
  key,
  label,
  type,
  defaultValue,
});

const ACCENT = "#1f3a5f";
const MUTED = "#64748b";
const SHADE = "#eef2f7";

const NORMAL: PageSettings = { size: "A4", orientation: "portrait", margins: { top: 40, right: 20, bottom: 22, left: 20 } };

const small = (html: string, color = MUTED) => `<span style="color: ${color}; font-size: 9pt">${html}</span>`;
const cell = (html: string, style = "") => `<td${style ? ` style="${style}"` : ""}><p>${html}</p></td>`;
const plain = "border: none";

/** Organization name left, contact details right; no borders. */
const LETTERHEAD = `<table><tbody><tr>
<td style="${plain}"><p><span style="color: ${ACCENT}; font-size: 16pt"><strong>${f("org.name", "Organization name")}</strong></span></p><p>${small(f("org.website", "Organization website"))}</p></td>
<td style="${plain}"><p style="text-align: right">${small(f("org.address", "Organization address"))}</p><p style="text-align: right">${small(f("org.phone", "Organization phone"))}</p></td>
</tr></tbody></table>`;

const PAGE_FOOTER = `<p style="text-align: center">${small(
  `${f("org.name", "Organization name")} · Page ${f("page", "Page number")} of ${f("numpages", "Total pages")}`,
  "#94a3b8",
)}</p>`;

const heading = (text: string) => `<h2><span style="color: ${ACCENT}">${text}</span></h2>`;

export const STARTER_TEMPLATES: StarterTemplate[] = [
  {
    id: "proposal",
    name: "Proposal",
    description: "Cover, overview, scope, timeline, itemised pricing with GST, terms and sign-off. Filled in by Proposals.",
    category: "proposal",
    page: NORMAL,
    header: LETTERHEAD,
    footer: PAGE_FOOTER,
    // Filled in by Proposals (backend proposal.service.js); pricing_table becomes the itemised table.
    fields: [
      field("proposal_number", "Proposal number"),
      field("proposal_title", "Proposal title"),
      field("proposal_date", "Proposal date", "date"),
      field("valid_until", "Valid until", "date"),
      field("client_company", "Client company"),
      field("client_name", "Client contact"),
      field("client_address", "Client address", "multiline"),
      field("client_gstin", "Client GSTIN"),
      field("total_amount", "Total amount", "number"),
      field("total_words", "Total in words"),
    ],
    content: `<p>${small(`Proposal ${f("proposal_number", "Proposal number")} · ${f("proposal_date", "Proposal date")}`)}</p>
<h1><span style="color: ${ACCENT}">${f("proposal_title", "Proposal title")}</span></h1>
<table><tbody><tr>
<td style="${plain}"><p>${small("Prepared for")}</p><p><strong>${f("client_company", "Client company")}</strong></p><p>Attn: ${f("client_name", "Client contact")}</p><p>${f("client_address", "Client address")}</p><p>${small(`GSTIN: ${f("client_gstin", "Client GSTIN")}`)}</p></td>
<td style="${plain}"><p style="text-align: right">${small("Prepared by")}</p><p style="text-align: right"><strong>${f("org.name", "Organization name")}</strong></p><p style="text-align: right">${f("sender.name", "Your name")}</p><p style="text-align: right">${small(`Valid until ${f("valid_until", "Valid until")}`)}</p></td>
</tr></tbody></table>
${heading("Overview")}
<p>Thank you for the opportunity to work with ${f("client_company", "Client company")}. This proposal sets out what we will deliver, when, and what it will cost.</p>
${heading("Scope of work")}
<ul><li><p>Discovery and requirements workshop</p></li><li><p>Design and review rounds</p></li><li><p>Build, testing and launch</p></li><li><p>Handover and 30 days of support</p></li></ul>
${heading("Timeline")}
<table><tbody>
<tr><th><p>Phase</p></th><th><p>Duration</p></th><th><p>Outcome</p></th></tr>
<tr>${cell("Discovery")}${cell("1 week")}${cell("Agreed requirements")}</tr>
<tr>${cell("Design")}${cell("2 weeks")}${cell("Approved designs")}</tr>
<tr>${cell("Build &amp; launch")}${cell("4 weeks")}${cell("Live project")}</tr>
</tbody></table>
${heading("Investment")}
<p>${f("pricing_table", "Pricing table")}</p>
${heading("Payment terms")}
<ul><li><p>50% on acceptance, 50% on delivery.</p></li><li><p>Invoices are payable within 15 days.</p></li></ul>
${heading("Acceptance")}
<p>You can accept this proposal online with the link in our email, or sign below and send us a copy.</p>
<table><tbody><tr>
<td style="${plain}"><p>For ${f("org.name", "Organization name")}</p><p></p><p>____________________________</p><p>${f("sender.name", "Your name")}</p></td>
<td style="${plain}"><p>For ${f("client_company", "Client company")}</p><p></p><p>____________________________</p><p>${f("client_name", "Client contact")}</p></td>
</tr></tbody></table>`,
  },
  {
    id: "quotation",
    name: "Quotation",
    description: "Numbered quote with line items, taxes and payment terms.",
    category: "quotation",
    page: NORMAL,
    header: LETTERHEAD,
    footer: PAGE_FOOTER,
    fields: [
      field("quote_number", "Quote number"),
      field("client_name", "Client name"),
      field("client_address", "Client address", "multiline"),
      field("valid_until", "Valid until", "date"),
      field("subtotal", "Subtotal", "number"),
      field("tax", "Tax", "number"),
      field("total", "Total", "number"),
    ],
    content: `<table><tbody><tr>
<td style="${plain}"><h1><span style="color: ${ACCENT}">Quotation</span></h1><p>${small("Quote to")}</p><p><strong>${f("client_name", "Client name")}</strong></p><p>${f("client_address", "Client address")}</p></td>
<td style="${plain}"><p style="text-align: right">${small("Quote no.")} <strong>${f("quote_number", "Quote number")}</strong></p><p style="text-align: right">${small("Date")} ${f("today", "Today's date")}</p><p style="text-align: right">${small("Valid until")} ${f("valid_until", "Valid until")}</p></td>
</tr></tbody></table>
<table><tbody>
<tr><th><p>#</p></th><th><p>Description</p></th><th><p style="text-align: right">Qty</p></th><th><p style="text-align: right">Rate</p></th><th><p style="text-align: right">Amount</p></th></tr>
<tr>${cell("1")}${cell("")}<td><p style="text-align: right">1</p></td><td><p style="text-align: right">0.00</p></td><td><p style="text-align: right">0.00</p></td></tr>
<tr>${cell("2")}${cell("")}<td><p style="text-align: right">1</p></td><td><p style="text-align: right">0.00</p></td><td><p style="text-align: right">0.00</p></td></tr>
<tr>${cell("3")}${cell("")}<td><p style="text-align: right">1</p></td><td><p style="text-align: right">0.00</p></td><td><p style="text-align: right">0.00</p></td></tr>
</tbody></table>
<table><tbody>
<tr><td style="${plain}"><p></p></td><td><p>Subtotal</p></td><td><p style="text-align: right">₹ ${f("subtotal", "Subtotal")}</p></td></tr>
<tr><td style="${plain}"><p></p></td><td><p>Tax (GST)</p></td><td><p style="text-align: right">₹ ${f("tax", "Tax")}</p></td></tr>
<tr><td style="${plain}"><p></p></td><td style="background-color: ${SHADE}"><p><strong>Total</strong></p></td><td style="background-color: ${SHADE}"><p style="text-align: right"><strong>₹ ${f("total", "Total")}</strong></p></td></tr>
</tbody></table>
${heading("Terms")}
<ul><li><p>50% advance, balance on delivery.</p></li><li><p>Payment within 15 days of invoice.</p></li></ul>
<p></p><p>For ${f("org.name", "Organization name")}</p><p>${f("sender.name", "Your name")}</p>`,
  },
  {
    id: "salary_slip",
    name: "Salary slip",
    description: "Employee details, earnings and deductions with loss of pay, net pay in words. Filled in by Payroll.",
    category: "salary_slip",
    page: { size: "A4", orientation: "portrait", margins: { top: 40, right: 18, bottom: 20, left: 18 } },
    header: `<p style="text-align: center"><span style="color: ${ACCENT}; font-size: 16pt"><strong>${f("org.name", "Organization name")}</strong></span></p><p style="text-align: center">${small(f("org.address", "Organization address"))}</p>`,
    footer: `<p style="text-align: center">${small("This is a computer-generated salary slip and does not need a signature.", "#94a3b8")}</p>`,
    fields: [
      field("month", "Pay period (e.g. December 2026)"),
      field("employee_name", "Employee name"),
      field("employee_id", "Employee ID"),
      field("designation", "Designation"),
      field("department", "Department"),
      field("date_of_joining", "Date of joining", "date"),
      field("pan", "PAN"),
      field("bank_account", "Bank account"),
      field("days_worked", "Paid days", "number"),
      field("basic", "Basic", "number"),
      field("hra", "HRA", "number"),
      field("special_allowance", "Special allowance", "number"),
      field("bonus", "Bonus", "number", "0"),
      field("gross_earnings", "Gross earnings", "number"),
      field("pf", "Provident fund", "number"),
      field("professional_tax", "Professional tax", "number"),
      field("tds", "TDS", "number", "0"),
      field("other_deductions", "Other deductions", "number", "0"),
      field("lop_days", "Loss of pay days", "number", "0"),
      field("lop_amount", "Loss of pay amount", "number", "0"),
      field("total_deductions", "Total deductions", "number"),
      field("net_pay", "Net pay", "number"),
      field("net_pay_words", "Net pay in words"),
    ],
    content: `<h2 style="text-align: center"><span style="color: ${ACCENT}">Salary slip for ${f("month", "Pay period (e.g. December 2026)")}</span></h2>
<table><tbody>
<tr><td style="background-color: ${SHADE}"><p>${small("Employee name")}</p></td>${cell(`<strong>${f("employee_name", "Employee name")}</strong>`)}<td style="background-color: ${SHADE}"><p>${small("Employee ID")}</p></td>${cell(f("employee_id", "Employee ID"))}</tr>
<tr><td style="background-color: ${SHADE}"><p>${small("Designation")}</p></td>${cell(f("designation", "Designation"))}<td style="background-color: ${SHADE}"><p>${small("Department")}</p></td>${cell(f("department", "Department"))}</tr>
<tr><td style="background-color: ${SHADE}"><p>${small("Date of joining")}</p></td>${cell(f("date_of_joining", "Date of joining"))}<td style="background-color: ${SHADE}"><p>${small("PAN")}</p></td>${cell(f("pan", "PAN"))}</tr>
<tr><td style="background-color: ${SHADE}"><p>${small("Bank account")}</p></td>${cell(f("bank_account", "Bank account"))}<td style="background-color: ${SHADE}"><p>${small("Paid days")}</p></td>${cell(f("days_worked", "Paid days"))}</tr>
</tbody></table>
<table><tbody>
<tr><th><p>Earnings</p></th><th><p style="text-align: right">Amount (₹)</p></th><th><p>Deductions</p></th><th><p style="text-align: right">Amount (₹)</p></th></tr>
<tr>${cell("Basic")}<td><p style="text-align: right">${f("basic", "Basic")}</p></td>${cell("Provident fund")}<td><p style="text-align: right">${f("pf", "Provident fund")}</p></td></tr>
<tr>${cell("House rent allowance")}<td><p style="text-align: right">${f("hra", "HRA")}</p></td>${cell("Professional tax")}<td><p style="text-align: right">${f("professional_tax", "Professional tax")}</p></td></tr>
<tr>${cell("Special allowance")}<td><p style="text-align: right">${f("special_allowance", "Special allowance")}</p></td>${cell("TDS")}<td><p style="text-align: right">${f("tds", "TDS")}</p></td></tr>
<tr>${cell("Bonus")}<td><p style="text-align: right">${f("bonus", "Bonus")}</p></td>${cell("Other deductions")}<td><p style="text-align: right">${f("other_deductions", "Other deductions")}</p></td></tr>
<tr>${cell("")}<td><p></p></td>${cell(`Loss of pay (${f("lop_days", "Loss of pay days")} days)`)}<td><p style="text-align: right">${f("lop_amount", "Loss of pay amount")}</p></td></tr>
<tr><td style="background-color: ${SHADE}"><p><strong>Gross earnings</strong></p></td><td style="background-color: ${SHADE}"><p style="text-align: right"><strong>${f("gross_earnings", "Gross earnings")}</strong></p></td><td style="background-color: ${SHADE}"><p><strong>Total deductions</strong></p></td><td style="background-color: ${SHADE}"><p style="text-align: right"><strong>${f("total_deductions", "Total deductions")}</strong></p></td></tr>
</tbody></table>
<table><tbody><tr><td style="background-color: #e3efff"><p><span style="font-size: 13pt"><strong>Net pay: ₹ ${f("net_pay", "Net pay")}</strong></span></p><p>${small(`Rupees ${f("net_pay_words", "Net pay in words")} only`)}</p></td></tr></tbody></table>`,
  },
  {
    id: "offer_letter",
    name: "Offer letter",
    description: "Letterhead, role, compensation, joining date and acceptance.",
    category: "offer_letter",
    page: NORMAL,
    header: LETTERHEAD,
    footer: PAGE_FOOTER,
    fields: [
      field("candidate_name", "Candidate name"),
      field("candidate_address", "Candidate address", "multiline"),
      field("designation", "Designation"),
      field("department", "Department"),
      field("joining_date", "Joining date", "date"),
      field("annual_ctc", "Annual CTC", "number"),
      field("work_location", "Work location"),
      field("reporting_manager", "Reporting manager"),
      field("accept_by", "Accept by", "date"),
    ],
    content: `<p>${f("today", "Today's date")}</p>
<p><strong>${f("candidate_name", "Candidate name")}</strong><br>${f("candidate_address", "Candidate address")}</p>
<p><strong>Subject: Offer of employment</strong></p>
<p>Dear ${f("candidate_name", "Candidate name")},</p>
<p>We are pleased to offer you the position of <strong>${f("designation", "Designation")}</strong> in our ${f("department", "Department")} team at ${f("org.name", "Organization name")}. We were impressed by your experience and believe you will be a great addition to the team.</p>
<table><tbody>
<tr><td style="background-color: ${SHADE}"><p>Designation</p></td>${cell(f("designation", "Designation"))}</tr>
<tr><td style="background-color: ${SHADE}"><p>Joining date</p></td>${cell(f("joining_date", "Joining date"))}</tr>
<tr><td style="background-color: ${SHADE}"><p>Annual CTC</p></td>${cell(`₹ ${f("annual_ctc", "Annual CTC")}`)}</tr>
<tr><td style="background-color: ${SHADE}"><p>Work location</p></td>${cell(f("work_location", "Work location"))}</tr>
<tr><td style="background-color: ${SHADE}"><p>Reporting to</p></td>${cell(f("reporting_manager", "Reporting manager"))}</tr>
</tbody></table>
<p>This offer is subject to the verification of your documents and references. Please sign and return a copy of this letter by ${f("accept_by", "Accept by")} to confirm your acceptance.</p>
<p>We look forward to welcoming you.</p>
<p>Warm regards,</p><p></p>
<p><strong>${f("sender.name", "Your name")}</strong><br>${f("org.name", "Organization name")}</p>
<div data-type="page-break"></div>
<h3>Acceptance</h3>
<p>I accept the offer of employment on the terms set out above.</p>
<p></p><p>Signature: ____________________________ Date: ______________</p>
<p>${f("candidate_name", "Candidate name")}</p>`,
  },
  {
    id: "letter",
    name: "Letter on letterhead",
    description: "A simple business letter with your letterhead.",
    category: "letter",
    page: NORMAL,
    header: LETTERHEAD,
    footer: PAGE_FOOTER,
    fields: [
      field("recipient_name", "Recipient name"),
      field("recipient_address", "Recipient address", "multiline"),
      field("subject", "Subject"),
    ],
    content: `<p>${f("today", "Today's date")}</p>
<p><strong>${f("recipient_name", "Recipient name")}</strong><br>${f("recipient_address", "Recipient address")}</p>
<p><strong>Subject: ${f("subject", "Subject")}</strong></p>
<p>Dear ${f("recipient_name", "Recipient name")},</p>
<p></p>
<p>Yours sincerely,</p><p></p>
<p><strong>${f("sender.name", "Your name")}</strong><br>${f("org.name", "Organization name")}</p>`,
  },
  ...HR_LETTERS(),
];

/**
 * HR letters, filled in from the employee's record by People → Letters (backend hrRecords.service.js
 * LETTER_FIELDS). Any field left empty there (e.g. no CTC without payroll access) stays to fill in.
 */
function HR_LETTERS(): StarterTemplate[] {
  const emp = {
    name: field("employee_name", "Employee name"),
    first: field("employee_first_name", "Employee first name"),
    id: field("employee_id", "Employee ID"),
    designation: field("designation", "Designation"),
    department: field("department", "Department"),
    doj: field("date_of_joining", "Date of joining", "date"),
    manager: field("reporting_manager", "Reporting manager"),
    location: field("work_location", "Work location"),
    address: field("employee_address", "Employee address", "multiline"),
    type: field("employment_type", "Employment type"),
    probationMonths: field("probation_months", "Probation (months)", "number"),
    probationEnd: field("probation_end_date", "Probation end date", "date"),
    confirmation: field("confirmation_date", "Confirmation date", "date"),
    notice: field("notice_period_days", "Notice period (days)", "number"),
    resigned: field("resignation_date", "Resignation date", "date"),
    lwd: field("last_working_day", "Last working day", "date"),
    ctc: field("annual_ctc", "Annual CTC", "number"),
    ctcWords: field("annual_ctc_words", "Annual CTC in words"),
  };
  const v = (fl: TemplateField) => f(fl.key, fl.label);
  const signOff = `<p>Yours sincerely,</p><p></p><p></p>
<p><strong>${f("sender.name", "Your name")}</strong><br>For ${f("org.name", "Organization name")}</p>`;
  const to = `<p>${f("today", "Today's date")}</p>
<p><strong>${v(emp.name)}</strong> (${v(emp.id)})<br>${v(emp.designation)}, ${v(emp.department)}</p>`;
  const base = { category: "letter" as const, page: NORMAL, header: LETTERHEAD, footer: PAGE_FOOTER };

  return [
    {
      ...base,
      id: "appointment_letter",
      name: "Appointment letter",
      description: "Formal appointment on joining: role, date, probation, pay and notice period.",
      fields: [emp.name, emp.first, emp.id, emp.designation, emp.department, emp.doj, emp.manager, emp.location, emp.address, emp.type, emp.probationMonths, emp.notice, emp.ctc, emp.ctcWords],
      content: `<p>${f("today", "Today's date")}</p>
<p><strong>${v(emp.name)}</strong><br>${v(emp.address)}</p>
<p><strong>Subject: Letter of appointment</strong></p>
<p>Dear ${v(emp.first)},</p>
<p>Further to your acceptance of our offer, we are pleased to appoint you as <strong>${v(emp.designation)}</strong> in the ${v(emp.department)} department of ${f("org.name", "Organization name")}, on the following terms.</p>
<table><tbody>
<tr><td style="background-color: ${SHADE}"><p>Employee ID</p></td>${cell(v(emp.id))}</tr>
<tr><td style="background-color: ${SHADE}"><p>Date of joining</p></td>${cell(v(emp.doj))}</tr>
<tr><td style="background-color: ${SHADE}"><p>Employment type</p></td>${cell(v(emp.type))}</tr>
<tr><td style="background-color: ${SHADE}"><p>Reporting to</p></td>${cell(v(emp.manager))}</tr>
<tr><td style="background-color: ${SHADE}"><p>Work location</p></td>${cell(v(emp.location))}</tr>
<tr><td style="background-color: ${SHADE}"><p>Annual CTC</p></td>${cell(`₹ ${v(emp.ctc)} (Rupees ${v(emp.ctcWords)} only)`)}</tr>
</tbody></table>
<p><strong>Probation.</strong> You will be on probation for ${v(emp.probationMonths)} months from your date of joining. On satisfactory completion your employment will be confirmed in writing.</p>
<p><strong>Notice period.</strong> After confirmation, either party may end this employment by giving ${v(emp.notice)} days’ notice in writing, or pay in lieu of notice.</p>
<p><strong>Confidentiality.</strong> You will keep the company’s and its clients’ information confidential during and after your employment, and follow the company’s policies as updated from time to time.</p>
<p>Please sign and return a copy of this letter as your acceptance of these terms.</p>
${signOff}
<p></p><p>Accepted: ____________________________ Date: ______________</p>`,
    },
    {
      ...base,
      id: "confirmation_letter",
      name: "Confirmation letter",
      description: "Confirms employment after a successful probation.",
      fields: [emp.name, emp.first, emp.id, emp.designation, emp.department, emp.doj, emp.confirmation],
      content: `${to}
<p><strong>Subject: Confirmation of employment</strong></p>
<p>Dear ${v(emp.first)},</p>
<p>We are pleased to inform you that you have successfully completed your probation, and your employment as <strong>${v(emp.designation)}</strong> is confirmed with effect from <strong>${v(emp.confirmation)}</strong>.</p>
<p>All other terms of your appointment dated ${v(emp.doj)} remain unchanged. Thank you for your contribution so far; we look forward to your continued growth with ${f("org.name", "Organization name")}.</p>
${signOff}`,
    },
    {
      ...base,
      id: "relieving_letter",
      name: "Relieving letter",
      description: "Accepts the resignation and relieves the employee on their last working day.",
      fields: [emp.name, emp.first, emp.id, emp.designation, emp.department, emp.doj, emp.resigned, emp.lwd],
      content: `${to}
<p><strong>Subject: Relieving letter</strong></p>
<p>Dear ${v(emp.first)},</p>
<p>This is with reference to your resignation dated ${v(emp.resigned)}. We accept your resignation, and you are relieved from your duties as ${v(emp.designation)} at the close of business on <strong>${v(emp.lwd)}</strong>.</p>
<p>We confirm that you have handed over your responsibilities and the company property in your possession. Your full and final settlement will be processed as per company policy.</p>
<p>We thank you for your contribution and wish you the very best for the future.</p>
${signOff}`,
    },
    {
      ...base,
      id: "experience_letter",
      name: "Experience certificate",
      description: "To whom it may concern: dates of employment and last designation.",
      fields: [emp.name, emp.id, emp.designation, emp.department, emp.doj, emp.lwd],
      content: `<p>${f("today", "Today's date")}</p>
<h2 style="text-align: center"><span style="color: ${ACCENT}">TO WHOM IT MAY CONCERN</span></h2>
<p>This is to certify that <strong>${v(emp.name)}</strong> (Employee ID ${v(emp.id)}) was employed with ${f("org.name", "Organization name")} from <strong>${v(emp.doj)}</strong> to <strong>${v(emp.lwd)}</strong>. At the time of leaving, they held the position of <strong>${v(emp.designation)}</strong> in the ${v(emp.department)} department.</p>
<p>During their time with us we found them sincere and hardworking. We wish them success in their future endeavours.</p>
<p></p>
<p>For <strong>${f("org.name", "Organization name")}</strong></p><p></p><p></p>
<p><strong>${f("sender.name", "Your name")}</strong><br>Authorised signatory</p>`,
    },
  ];
}

export const BLANK_PAGE: PageSettings = { size: "A4", orientation: "portrait", margins: { top: 25, right: 25, bottom: 25, left: 25 } };
