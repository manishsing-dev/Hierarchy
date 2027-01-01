// Educational ABO/Rh red-cell compatibility only, not donor eligibility or crossmatch.
// Sources: American Red Cross blood types and NHSBT transfusion FAQs (reviewed 1 Jan 2027).
export const BLOOD_GROUPS=Object.freeze(['O-','O+','A-','A+','B-','B+','AB-','AB+']);
export function redCellTypeCompatible(donor,recipient){
 if(!BLOOD_GROUPS.includes(donor)||!BLOOD_GROUPS.includes(recipient))return null;
 const donorABO=donor.slice(0,-1),recipientABO=recipient.slice(0,-1);
 const abo=donorABO==='O'||recipientABO==='AB'||donorABO===recipientABO;
 const rh=donor.endsWith('-')||recipient.endsWith('+');
 return abo&&rh;
}
export function theoreticalDonorTypes(recipient){
 if(!BLOOD_GROUPS.includes(recipient))return [];
 return BLOOD_GROUPS.filter(donor=>redCellTypeCompatible(donor,recipient)===true);
}
export function theoreticalRecipientTypes(donor){
 if(!BLOOD_GROUPS.includes(donor))return [];
 return BLOOD_GROUPS.filter(recipient=>redCellTypeCompatible(donor,recipient)===true);
}
