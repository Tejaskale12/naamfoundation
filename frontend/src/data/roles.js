// Shown in Users & Roles. The real checks are done by the backend.
export const RBAC_MATRIX = [
  { module: 'Dashboard & Reports', 'Super Admin': 'Full Access', 'Sub Admin': 'Full Access', Driver: 'No Access', 'NM Coordinator': 'No Access' },
  { module: 'Kits, Vehicles, Places & Beneficiaries', 'Super Admin': 'Full Access', 'Sub Admin': 'Create / Edit', Driver: 'No Access', 'NM Coordinator': 'View Own Beneficiaries' },
  { module: 'Admin Accounts, Activate / Deactivate & Delete', 'Super Admin': 'Full Access', 'Sub Admin': 'No Access', Driver: 'No Access', 'NM Coordinator': 'No Access' },
  { module: 'Trips', 'Super Admin': 'Create / Cancel', 'Sub Admin': 'Create / Cancel', Driver: 'View Own Trips', 'NM Coordinator': 'View Own Deliveries' },
  { module: 'Dispatch & Arrival (Stage 1 & 2)', 'Super Admin': 'View', 'Sub Admin': 'View', Driver: 'Execute & Get OTP', 'NM Coordinator': 'View' },
  { module: 'Receive & Give Kits (Stage 3 & 4)', 'Super Admin': 'Review Mismatch', 'Sub Admin': 'Review Mismatch', Driver: 'View', 'NM Coordinator': 'Verify OTP & Give Kits' },
  { module: 'Audit Lock & Certificate (Stage 5)', 'Super Admin': 'Approve & Lock', 'Sub Admin': 'View Certificate', Driver: 'No Access', 'NM Coordinator': 'No Access' },
];
