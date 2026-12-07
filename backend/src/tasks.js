// CONTRACT-OBDX §5: the journey tasks the Demo Bank app runs (against OBDX, in
// the app). The platform never runs them; this catalog is what the Studio
// knows about each one: what it reads, what it gives back for the screens,
// and sample outcomes for the console's journey walk-through (sample values
// only, never a customer's). Keep the names in step with the app's host
// `tasks` (RetailDxpHost / LoanRepayTasks.names).
const TASK_CATALOG = {
  'loan.repay.validate': {
    title: 'Validate a loan repayment',
    description: 'Checks the amount against the loan\'s outstanding balance and the chosen settlement account, then remembers the reviewed request (in the app only).',
    reads: ['args.id', 'state.amount', 'state.from'],
    gives: ['fromLabel', 'loanName', 'loanNumber', 'currency', 'amountDisplay'],
    outcomes: {
      success: { data: { fromLabel: 'Sample Savings · •••• 1234', loanName: 'Sample Home Loan', loanNumber: '•••• 9012', currency: 'INR', amountDisplay: '₹2,000.00' } },
      error: { message: 'Amount cannot exceed the outstanding balance.' },
    },
  },
  'loan.repay.submit': {
    title: 'Submit a loan repayment',
    description: 'Pays exactly what was reviewed (POST …/loan/{id}/repayments). When OBDX asks for an OTP (417 + X-CHALLENGE) it is a challenge: the journey goes to its onChallenge screen and runs this task again with state.otp.',
    reads: ['the reviewed request', 'state.otp (when challenged)'],
    gives: ['reference', 'paidDisplay', 'otpHint (challenge)'],
    outcomes: {
      success: { data: { reference: 'SAMPLE-REF-0001', paidDisplay: '₹2,000.00', otp: null } },
      challenge: { data: { otpHint: '3 attempts left', otp: null } },
      error: { message: 'Insufficient balance in the selected account.' },
    },
  },
};

const TASKS = Object.keys(TASK_CATALOG);

module.exports = { TASK_CATALOG, TASKS };
