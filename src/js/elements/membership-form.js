const membershipForm = document.getElementById('membership-form');
const membershipName = membershipForm.elements.namedItem('name');
const membershipSubmit = membershipForm.querySelector('button[type="submit"]');

membershipName.addEventListener('input', () => membershipName.setCustomValidity(''));

membershipForm.addEventListener('submit', (event) => {
    event.preventDefault();

    const details = new FormData(membershipForm);
    const name = details.get('name').trim();
    if (!name) {
        membershipName.setCustomValidity('Bitte gib deinen Vor- und Nachnamen ein.');
        membershipName.reportValidity();
        return;
    }

    const phone = details.get('phone').trim();
    const age = details.get('age');
    const message = details.get('message').trim();
    const lines = [
        'Hallo liebes SKV-Team,',
        '',
        'ich möchte euren Verein kennenlernen.',
        '',
        `Name: ${name}`,
        `Interesse: ${details.get('interest')}`,
    ];

    if (phone) {
        lines.push(`Telefonnummer: ${phone}`);
    }

    if (age) {
        lines.push(`Altersgruppe: ${age}`);
    }

    if (message) {
        lines.push('', 'Meine Nachricht:', message);
    }

    const body = encodeURIComponent(lines.join('\r\n'));
    window.location.href = `mailto:info@skvonline.de?subject=Mitglied%20werden&body=${body}`;
});

membershipSubmit.disabled = false;
