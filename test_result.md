#====================================================================================================
# START - Testing Protocol - DO NOT EDIT OR REMOVE THIS SECTION
#====================================================================================================

# THIS SECTION CONTAINS CRITICAL TESTING INSTRUCTIONS FOR BOTH AGENTS
# BOTH MAIN_AGENT AND TESTING_AGENT MUST PRESERVE THIS ENTIRE BLOCK

# Communication Protocol:
# If the `testing_agent` is available, main agent should delegate all testing tasks to it.
#
# You have access to a file called `test_result.md`. This file contains the complete testing state
# and history, and is the primary means of communication between main and the testing agent.
#
# Main and testing agents must follow this exact format to maintain testing data. 
# The testing data must be entered in yaml format Below is the data structure:
# 
## user_problem_statement: {problem_statement}
## backend:
##   - task: "Task name"
##     implemented: true
##     working: true  # or false or "NA"
##     file: "file_path.py"
##     stuck_count: 0
##     priority: "high"  # or "medium" or "low"
##     needs_retesting: false
##     status_history:
##         -working: true  # or false or "NA"
##         -agent: "main"  # or "testing" or "user"
##         -comment: "Detailed comment about status"
##
## frontend:
##   - task: "Task name"
##     implemented: true
##     working: true  # or false or "NA"
##     file: "file_path.js"
##     stuck_count: 0
##     priority: "high"  # or "medium" or "low"
##     needs_retesting: false
##     status_history:
##         -working: true  # or false or "NA"
##         -agent: "main"  # or "testing" or "user"
##         -comment: "Detailed comment about status"
##
## metadata:
##   created_by: "main_agent"
##   version: "1.0"
##   test_sequence: 0
##   run_ui: false
##
## test_plan:
##   current_focus:
##     - "Task name 1"
##     - "Task name 2"
##   stuck_tasks:
##     - "Task name with persistent issues"
##   test_all: false
##   test_priority: "high_first"  # or "sequential" or "stuck_first"
##
## agent_communication:
##     -agent: "main"  # or "testing" or "user"
##     -message: "Communication message between agents"

# Protocol Guidelines for Main agent
#
# 1. Update Test Result File Before Testing:
#    - Main agent must always update the `test_result.md` file before calling the testing agent
#    - Add implementation details to the status_history
#    - Set `needs_retesting` to true for tasks that need testing
#    - Update the `test_plan` section to guide testing priorities
#    - Add a message to `agent_communication` explaining what you've done
#
# 2. Incorporate User Feedback:
#    - When a user provides feedback that something is or isn't working, add this information to the relevant task's status_history
#    - Update the working status based on user feedback
#    - If a user reports an issue with a task that was marked as working, increment the stuck_count
#    - Whenever user reports issue in the app, if we have testing agent and task_result.md file so find the appropriate task for that and append in status_history of that task to contain the user concern and problem as well 
#
# 3. Track Stuck Tasks:
#    - Monitor which tasks have high stuck_count values or where you are fixing same issue again and again, analyze that when you read task_result.md
#    - For persistent issues, use websearch tool to find solutions
#    - Pay special attention to tasks in the stuck_tasks list
#    - When you fix an issue with a stuck task, don't reset the stuck_count until the testing agent confirms it's working
#
# 4. Provide Context to Testing Agent:
#    - When calling the testing agent, provide clear instructions about:
#      - Which tasks need testing (reference the test_plan)
#      - Any authentication details or configuration needed
#      - Specific test scenarios to focus on
#      - Any known issues or edge cases to verify
#
# 5. Call the testing agent with specific instructions referring to test_result.md
#
# IMPORTANT: Main agent must ALWAYS update test_result.md BEFORE calling the testing agent, as it relies on this file to understand what to test next.

#====================================================================================================
# END - Testing Protocol - DO NOT EDIT OR REMOVE THIS SECTION
#====================================================================================================



#====================================================================================================
# Testing Data - Main Agent and testing sub agent both should log testing data below this section
#====================================================================================================

user_problem_statement: |
  Build a production-grade full-stack mobile-first invoice maker application for R A B Enterprises.
  Requirements: Secure PIN access, Admin login, digital signature capture (PanResponder),
  customizable invoice builder, high-quality A4 single-page PDF (Indian GST format with proper
  spacing), WhatsApp sharing with a pre-filled thank-you note, dashboard analytics,
  client/service management, editable taxes per invoice, and premium light-themed UI with
  yellow color accents inspired by the brand logo.

backend:
  - task: "Single-page A4 PDF rendering with yellow accents and tight spacing"
    implemented: true
    working: true
    file: "backend/server.py"
    stuck_count: 0
    priority: "high"
    needs_retesting: false
    status_history:
      - working: "NA"
        agent: "main"
        comment: "Tightened margins to 10mm 9mm, base font 9.5px line-height 1.4, added page-break-inside: avoid for all major sections, preserved yellow accents (FBBF24/FEF3C7). Validated render_invoice_html produces clean HTML."
      - working: true
        agent: "testing"
        comment: "GET /api/invoices/{id}/html returns HTML containing '@page { size: A4', 'page-break-inside: avoid', 'TAX INVOICE', 'R A B Enterprises', 'Authorized Signatory' and invoice number. After POST /api/auth/signature (drawn paths), regenerated HTML correctly embeds <svg> for the signature."
  - task: "Editable per-item taxes (GST %), interstate IGST switch, round-off"
    implemented: true
    working: true
    file: "backend/server.py"
    stuck_count: 0
    priority: "high"
    needs_retesting: false
    status_history:
      - working: true
        agent: "main"
        comment: "calc_invoice_totals respects gst_percent per item, is_interstate toggles IGST vs CGST/SGST split, round_off_enabled toggles grand-total rounding."
      - working: true
        agent: "testing"
        comment: "Verified with 2 items (12% and 18% GST), 5% overall discount, round_off_enabled=true. Intrastate result: cgst_total=1395.96, sgst_total=1395.96, igst_total=0, grand_total=18934 (integer, round-off active). Interstate result: cgst_total=0, sgst_total=0, igst_total=2791.92. Math matches expected per-item GST split."
  - task: "WhatsApp template stored in company settings (thank-you note)"
    implemented: true
    working: true
    file: "backend/server.py"
    stuck_count: 0
    priority: "medium"
    needs_retesting: false
    status_history:
      - working: true
        agent: "main"
        comment: "DEFAULT_COMPANY_SETTINGS.whatsapp_template contains warm Namaste + thank-you + invoice number + amount. Editable via PUT /api/settings."
      - working: true
        agent: "testing"
        comment: "GET /api/settings returns whatsapp_template containing 'thank you' (case-insensitive) substring as expected."
  - task: "Auth: PIN verify + admin login + signature save"
    implemented: true
    working: true
    file: "backend/server.py"
    stuck_count: 0
    priority: "high"
    needs_retesting: false
    status_history:
      - working: true
        agent: "testing"
        comment: "POST /api/auth/verify-pin with pin=2026 -> 200 success:true. POST /api/auth/login admin/RabAdmin@123 -> 200 with access_token. POST /api/auth/signature with drawn type+paths returns success:true and has_signature is reflected."
  - task: "Clients + Invoices CRUD"
    implemented: true
    working: true
    file: "backend/server.py"
    stuck_count: 0
    priority: "high"
    needs_retesting: false
    status_history:
      - working: true
        agent: "testing"
        comment: "POST /api/clients creates and returns id. POST /api/invoices builds invoice doc with totals, snapshots client+company, and assigns invoice_number via /settings counter. GET /api/invoices/{id}/html renders HTML."
  - task: "Dashboard stats endpoint"
    implemented: true
    working: true
    file: "backend/server.py"
    stuck_count: 0
    priority: "high"
    needs_retesting: false
    status_history:
      - working: true
        agent: "testing"
        comment: "GET /api/dashboard/stats returns 200 with all required keys: today, week, month, year, total_clients, total_invoices, daily_revenue (7-day list), top_services."

frontend:
  - task: "WhatsApp share with PDF + clipboard thank-you note"
    implemented: true
    working: "NA"
    file: "frontend/app/invoice/[id].tsx"
    stuck_count: 0
    priority: "high"
    needs_retesting: false
    status_history:
      - working: "NA"
        agent: "main"
        comment: "Generates PDF, copies thank-you template to clipboard, opens share sheet for WhatsApp. Web fallback uses wa.me URL with prefilled text."
  - task: "Yellow accent polish (dashboard revenue card + invoice totals + CTA border)"
    implemented: true
    working: "NA"
    file: "frontend/app/(tabs)/index.tsx, frontend/app/invoice/new.tsx"
    stuck_count: 0
    priority: "low"
    needs_retesting: false
    status_history:
      - working: "NA"
        agent: "main"
        comment: "Revenue card has yellow left border, builder totals card uses yellow background + border + dark-yellow titles, Create Invoice CTA has yellow border accent."

metadata:
  created_by: "main_agent"
  version: "1.3"
  test_sequence: 3
  run_ui: false

test_plan:
  current_focus:
    - "Single-page A4 PDF rendering with yellow accents and tight spacing"
  stuck_tasks: []
  test_all: false
  test_priority: "high_first"

agent_communication:
  - agent: "main"
    message: "Tightened PDF template (10mm/9mm margins, 9.5px font, page-break-inside: avoid on key sections) and improved WhatsApp share flow (copies thank-you note to clipboard then opens share sheet). Please test invoice creation + GET /api/invoices/{id}/html to ensure HTML is generated correctly with editable taxes (CGST/SGST and IGST cases) and signature embedding. Login: admin/RabAdmin@123, PIN: 2026."
  - agent: "testing"
    message: "Backend tested via /app/backend_test.py against EXPO_PUBLIC_BACKEND_URL+/api. All 12 assertions passed: PIN verify, admin login, settings whatsapp_template contains 'thank you', client creation, intrastate invoice (cgst=1395.96, sgst=1395.96, igst=0, grand_total=18934 integer round-off), interstate invoice (igst=2791.92, cgst=sgst=0), invoice HTML contains @page A4, page-break-inside: avoid, TAX INVOICE, R A B Enterprises, Authorized Signatory and the invoice number, signature save embeds <svg> in subsequent HTML, dashboard stats returns all required keys. No critical issues found."
