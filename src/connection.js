// Self-attestation only: this does not detect a VPN or verify invoice purpose.
export function requireConnection({purpose, vpn, location, eligible}) {
 if(!['vpn','donation','card'].includes(purpose))throw Error('Choose a payment purpose.');
 if(purpose==='vpn')return; // Subscription purchase must work before connection.
 if(vpn!=='on')throw Error('Confirm your VPN is on in Connection.');
 if(!['skip','done'].includes(location))throw Error('Confirm your location change or choose to keep your current location.');
 if(purpose==='card'&&!eligible)throw Error('Check card eligibility, fees and ID requirements first.');
}

// Fresh, per-action self-confirmation; never reuse a prior purchase/checkout answer.
export function confirmCardConnection(stage, confirm) {
 const label=stage==='purchase'?'Before buying the prepaid card':'Before paying the donation';
 if(!confirm(`${label}: open your VPN app and check it is connected. Change location if you want, then return. Is your VPN on and your chosen location ready?\n\nThis is your confirmation, not automatic detection. Location does not change card eligibility.`))throw Error('Paused. Check your VPN and location, then try again.');
}
