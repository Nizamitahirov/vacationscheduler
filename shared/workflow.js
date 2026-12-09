// shared/workflow.js — ərizə status maşını
export const STATUS_LABELS = {
  draft: 'Qaralama', submitted: 'Göndərildi', hr_review: 'HR yoxlamasında', returned: 'Düzəlişə qaytarıldı',
  manager_approval: 'Rəhbər təsdiqində', approved: 'Təsdiqləndi', rejected: 'Rədd edildi', confirmed: 'Əməkdaş təsdiqlədi',
  ordered: 'Əmr verildi', in_progress: 'Məzuniyyətdə', completed: 'Bitdi', cancelled: 'Ləğv edildi', superseded: 'Əvəz edildi',
};
export const STATUS_COLORS = {
  draft: 'gray', submitted: 'blue', hr_review: 'blue', returned: 'orange', manager_approval: 'amber', approved: 'green',
  rejected: 'red', confirmed: 'green', ordered: 'teal', in_progress: 'purple', completed: 'gray', cancelled: 'gray', superseded: 'gray',
};

/**
 * actor: { roles[], employeeId, isLineManagerOf(empId) }
 * Qaytarır: { to, error? }
 */
export function transition(req, action, actor, opts = {}) {
  const chain = opts.approvalChain || ['hr', 'line_manager'];
  const isOwner = actor.employeeId === req.employeeId;
  const isHr = actor.roles.includes('hr') || actor.roles.includes('hr_admin');
  const isAdmin = actor.roles.includes('hr_admin');
  const isLm = !!opts.isApprover; // line manager və ya delegat və ya yuxarı zəncir
  const s = req.status;
  const firstStep = chain.includes('hr') ? 'hr_review' : 'manager_approval';
  const err = (m) => ({ error: m });
  switch (action) {
    case 'submit':
      if (!isOwner && !isHr) return err('Yalnız əməkdaş və ya HR göndərə bilər');
      if (!['draft', 'returned'].includes(s)) return err('Bu statusda göndərmək olmaz');
      return { to: firstStep };
    case 'approve':
      if (s === 'hr_review') { if (!isHr) return err('HR yoxlaması tələb olunur'); if (isOwner) return err('Öz ərizənizi təsdiq edə bilməzsiniz (BR-13)'); return { to: 'manager_approval' }; }
      if (s === 'manager_approval') {
        if (isOwner) return err('Öz ərizənizi təsdiq edə bilməzsiniz (BR-13)');
        if (!isLm && !isAdmin) return err('Son təsdiq yalnız Line Manager (və ya əvəzedici) tərəfindəndir');
        return { to: 'approved' };
      }
      return err('Bu statusda təsdiq yoxdur');
    case 'return':
    case 'reject':
      if (!['hr_review', 'manager_approval'].includes(s)) return err('Bu statusda mümkün deyil');
      if (isOwner) return err('Öz ərizənizə qərar verə bilməzsiniz');
      if (s === 'hr_review' && !isHr) return err('İcazə yoxdur');
      if (s === 'manager_approval' && !isLm && !isAdmin && !isHr) return err('İcazə yoxdur');
      if (!opts.comment) return err('Şərh məcburidir');
      return { to: action === 'return' ? 'returned' : 'rejected' };
    case 'confirm':
      if (!isOwner) return err('Yalnız əməkdaş təsdiqləyir');
      if (s !== 'approved') return err('Yalnız təsdiqlənmiş plan üçün');
      return { to: 'confirmed' };
    case 'cancel':
      if (['ordered', 'in_progress'].includes(s)) { if (!isHr) return err('Əmrləşmiş məzuniyyəti yalnız HR ləğv əmri ilə ləğv edə bilər'); return { to: 'cancelled' }; }
      if (!['draft', 'submitted', 'hr_review', 'manager_approval', 'returned', 'approved', 'confirmed'].includes(s)) return err('Bu statusda ləğv olunmur');
      if (!isOwner && !isHr) return err('İcazə yoxdur');
      return { to: 'cancelled' };
    default:
      return err('Naməlum əməliyyat');
  }
}

export function availableActions(req, actor, opts = {}) {
  return ['submit', 'approve', 'return', 'reject', 'confirm', 'cancel'].filter((a) => !transition(req, a, actor, { ...opts, comment: 'x' }).error);
}
