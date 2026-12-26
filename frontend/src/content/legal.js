// Mad Album policies. Every statement here describes what the app really does:
// if storage, face search, cookies or retention change, change this text too.
// Block types: string = paragraph, array = bullet list. [label](url) makes a
// link and **text** makes bold (see LegalPage.jsx).

export const UPDATED = '26 December 2026';

export const BUSINESS = {
  name: 'MadTech Solutions',
  owner: 'Madhu Kunchala',
  place: 'Hyderabad, Telangana, India',
  email: 'madtechsolutions.in@gmail.com',
  phone: '+91 70956 82464',
  tel: '+917095682464',
};

const MAIL = `[${BUSINESS.email}](mailto:${BUSINESS.email})`;
const CALL = `[${BUSINESS.phone}](tel:${BUSINESS.tel})`;

export const LEGAL = {
  '/privacy': {
    title: 'Privacy policy',
    intro: 'What information Mad Album handles, why, and the choices you have.',
    sections: [
      ['Who we are', [
        `Mad Album is run by ${BUSINESS.name} (${BUSINESS.owner}), ${BUSINESS.place}. "We" means ${BUSINESS.name}. A "studio" is a photo studio that uses Mad Album. A "guest" is anyone who opens an album.`,
        'The studio decides which photos to upload and who gets the album link. We store and process those photos for the studio. For studio accounts and this website, we decide how information is used.',
      ]],
      ['What we handle', [[
        '**Studio account:** studio name, your name, email address, a protected (hashed) form of the password, logo, colours, and the contact details the studio adds. If you start registering but do not enter the code we email you, we delete those details within 2 days.',
        '**Events and photos:** event name (often the names of the people in it), date, venue, chapters and the photos a studio uploads or imports from Google Drive.',
        '**Face data:** a set of numbers made from each face found in the photos, used only for Find me. See [Face data policy](/face-data).',
        '**Guest selfies:** used for one search and not saved.',
        '**Technical records:** IP address, page requested, time and errors, kept in server logs for security and fixing problems.',
        '**Messages:** what you send us by email, phone or WhatsApp.',
      ],
      'Guests do not create an account, and we do not ask them for a name, phone number or email. We do not collect card or bank details on this website.']],
      ['Why we use it', [[
        'To create, show, share and download albums',
        'To let guests find their own photos',
        'To run studio accounts, give support and keep records of payment',
        'To keep the service secure and working',
        'To meet legal duties',
      ],
      'We do not sell personal information, show advertising, or use photos or face data to train AI.',
      'We rely on your consent, on our agreement with the studio, and on legal duties. Where consent is used you can withdraw it at any time. This does not affect what was done before.']],
      ['Who can see an album', [
        '**Anyone who has an album link can open the album and view and download its photos.** Please share links with care. The studio controls the link.',
        'We may open a studio\'s album when this is needed for support, security, a complaint or a legal duty.',
      ]],
      ['Who we share it with', [[
        '**Amazon Web Services (AWS)** hosts Mad Album. The live service runs on servers in Mumbai, India. Backup copies may be kept in another AWS region.',
        '**Google (Gmail)** delivers the emails we send, such as registration codes.',
        '**Google Drive** is contacted only when a studio imports photos from it.',
        '**WhatsApp, Instagram, phone or email** open only when you tap those buttons. Their own policies then apply.',
        '**Authorities**, when the law requires it.',
      ]]],
      ['How long we keep it', [[
        'Photos and their face data stay until the studio deletes them or the studio\'s plan ends.',
        'After a plan ends, the album closes. We keep the photos for 30 days so the studio can renew or ask for them, then delete them and their face data.',
        'Account and payment records are kept as long as tax and other laws require.',
        'Deleted items can remain in backups until those backups are replaced.',
      ]]],
      ['How we protect it', [
        'The website uses HTTPS. Passwords are stored in hashed form. Studio pages need a sign-in, and each studio can open only its own events. No online service is completely secure. If a breach affects your information, we will tell the affected studios and people, and the authorities, as the law requires.',
      ]],
      ['Your rights', [
        `You can ask what information we hold about you, and ask us to correct or delete it. You can also withdraw consent or make a complaint. Write to ${MAIL}. We reply within 30 days. We may ask for enough detail to confirm who you are and find the photo.`,
        'If your photo is in an album, you can contact the studio or us. See [how to have a photo removed](/face-data).',
      ]],
      ['Children', [
        'Event photos can include children. Studios must have a parent\'s or guardian\'s permission before uploading photos of a child. A parent or guardian can ask us to remove a photo or its face data. Children under 18 should use Find me only with a parent or guardian.',
      ]],
      ['People outside India', [
        'Your information is processed in India and may be backed up in another country. If the law where you live gives you more rights, we respect those rights.',
      ]],
      ['Changes and contact', [
        `We will update this page when our practices change, and show the new date at the top. Questions and complaints: see [Contact and grievances](/grievance).`,
      ]],
    ],
  },

  '/face-data': {
    title: 'Face data policy',
    intro: 'How Find me works, what is stored, and how to have your face data removed.',
    sections: [
      ['What happens', [[
        'When a studio uploads photos, Mad Album finds the faces in them. It turns each face into a list of numbers, called a face template.',
        'When a guest uses Find me, their selfie is turned into a template and compared with the templates in **that one album**.',
        'The guest sees the photos that are likely to match. Matches can be wrong or incomplete.',
      ]]],
      ['What is stored', [[
        '**Stored:** face templates from album photos, and where the face is in the photo. We do not attach a name to them.',
        '**Not stored:** the guest\'s selfie and the template made from it. Both are used for the search and then discarded.',
      ],
      'Face matching runs on our own server. We do not send faces to an outside face recognition company.']],
      ['What we never do', [[
        'Sell, rent or trade face data',
        'Search for a person across different events or studios',
        'Use face data for advertising, tracking, identity checks or AI training',
      ]]],
      ['Consent', [
        '**Guests:** Find me is optional. By choosing a photo in Find me, you agree to this one search. You can browse the whole album without it.',
        '**People in the photos:** the studio must tell its clients that Mad Album uses face matching, and get the permissions the law requires, before uploading. Some places require written consent from each person before a face is scanned. The studio must not upload photos from such an event unless it has that consent.',
      ]],
      ['When it is deleted', [[
        'When the studio deletes the photo or the event',
        'Within 30 days after the studio\'s plan ends, unless it is renewed',
        'When a valid removal request is completed',
      ],
      'Copies in backups remain until those backups are replaced.']],
      ['Have a photo or face data removed', [
        `Write to ${MAIL} with the album link and the photo, or a description of it. Tell us if you want the photo removed, or only its face data. You do not need to send an identity document at first.`,
        'We will tell the studio and reply within 30 days. If the photo is intimate, or shows a child at risk, say so in the subject line and we will act on it first.',
      ]],
    ],
  },

  '/terms': {
    title: 'Terms of service',
    intro: 'The agreement between MadTech Solutions and anyone who uses Mad Album.',
    sections: [
      ['Agreement', [
        `These terms apply when you use Mad Album, run by ${BUSINESS.name}, ${BUSINESS.place}. A studio accepts them when it registers or uses its account. Guests accept them when they open an album. If you do not agree, please do not use Mad Album. You must be 18 or older to hold a studio account.`,
      ]],
      ['What we provide', [
        'Mad Album lets a studio upload event photos, arrange them in chapters, share an album link, and let guests find photos with a selfie. Your plan sets the price, the storage and how long it lasts. Storage is counted by the size of the photos you upload.',
        '**Free trial:** a studio that registers on the website starts with a small amount of free storage, shown on the register page. A trial has no fixed end date. We may end trials that are not used, after telling the studio by email.',
        '**Mad Album is for viewing and sharing. It is not a backup.** Photos are resized to at most 1920 pixels on the longest side, and the original files are not kept. The studio must keep its own originals.',
      ]],
      ['Studio responsibilities', ['The studio agrees to:', [
        'Own the photos, or have permission to use and share them',
        'Tell clients that photos will be online and that face matching is used, and get the consents the law requires, including from parents or guardians of children',
        'Follow the privacy, biometric and copyright laws where the event takes place',
        'Keep its password safe and tell us quickly if someone else may have used it',
        'Share album links only with people who should have them',
        'Act on fair requests to remove a photo',
      ]]],
      ['What is not allowed', [[
        'Photos or content that are illegal, sexual, violent, hateful, or that exploit children',
        'Photos taken or shared without permission, or that break someone\'s privacy or copyright',
        'Using Find me to track, harass or identify someone without their knowledge',
        'Copying albums in bulk with automated tools, attacking the service, or trying to get into another account',
        'Reselling access without our written agreement',
      ]]],
      ['Who owns the photos', [
        'Photos stay the property of the studio or whoever owns the rights. The studio gives us permission to store, resize, show, scan for faces and deliver them, only to run Mad Album. We will ask before using a studio\'s photos to promote Mad Album. The Mad Album name, design and software belong to us.',
      ]],
      ['Payment', [
        'Prices are in Indian rupees unless we agree otherwise. Taxes are added where they apply. Payment is due before a plan starts or renews. Plans do not renew or charge automatically. See [Refunds and cancellation](/refunds).',
      ]],
      ['When a plan ends', [
        'The album closes when the plan ends. We keep the photos for 30 days so the studio can renew or ask for them. After that we delete them and cannot get them back.',
      ]],
      ['Removing content or stopping an account', [
        'We may remove content or pause an account that breaks these terms or the law, or puts others at risk. Where we can, we will tell the studio first and give it a chance to fix the problem. We may stop at once if there is serious harm or a legal order.',
      ]],
      ['Service and accuracy', [
        'We work to keep Mad Album running, but we cannot promise it will never stop or have errors. We may need to pause it for maintenance. Face matching can miss photos or show the wrong person, so do not use it for identity, security or legal decisions.',
      ]],
      ['Our liability', [
        'As far as the law allows, we are not responsible for indirect losses such as lost profit or lost business. Our total responsibility for any claim is limited to the amount the studio paid us for the plan in the 12 months before the claim.',
        'Nothing in these terms limits responsibility that the law does not let us limit, or removes your rights as a consumer.',
      ]],
      ['Claims caused by a studio', [
        'If someone makes a claim against us because a studio uploaded photos without permission or broke these terms, the studio will cover the reasonable cost of that claim. We will tell the studio promptly.',
      ]],
      ['Law and disputes', [
        'Please contact us first so we can try to settle the problem. Indian law applies, and the courts in Hyderabad, Telangana will decide disputes. This does not take away any right you have to go to a consumer commission or court where you live.',
      ]],
      ['Changes', [
        'If we make an important change to these terms, we will tell studios before it applies. Prices already paid do not change during a plan.',
      ]],
    ],
  },

  '/refunds': {
    title: 'Refunds and cancellation',
    intro: 'When you can cancel a plan and get your money back.',
    sections: [
      ['How a plan starts', [
        'Mad Album is an online service, so nothing is shipped. You can register and try it with a small amount of free storage. After we receive payment for a plan, we add its storage to your account, normally within 2 working days.',
      ]],
      ['Full refund', ['You get a full refund if:', [
        'You ask within 7 days of paying and have not uploaded any photos',
        'We could not set up your plan',
        'You were charged twice, or charged the wrong amount (we refund the extra)',
      ]]],
      ['If something does not work', [
        'Tell us what is wrong. If a main feature you paid for does not work and we cannot fix it within 7 working days, you can ask for a refund for the unused part of the plan.',
      ]],
      ['When there is no refund', [[
        'Photos have been uploaded and the service is working',
        'The plan was not used, or only partly used, after the first 7 days',
        'The account was stopped for breaking the [Terms of service](/terms)',
      ],
      'This does not take away any refund the law gives you.']],
      ['Cancelling', [
        `You can cancel at any time by writing to ${MAIL}. Plans do not renew by themselves, so you will not be charged again. The album stays open until the plan ends, unless you ask us to delete it sooner.`,
      ]],
      ['How to ask for a refund', [
        `Write to ${MAIL} with your studio name, payment date and reason. We reply within 3 working days. Approved refunds go back to the way you paid within 7 working days. Your bank may take a little longer.`,
      ]],
    ],
  },

  '/cookies': {
    title: 'Cookies',
    intro: 'Mad Album uses only what it needs to work. There are no advertising or tracking cookies.',
    sections: [
      ['Cookies we set', [[
        '**ma_session:** keeps a studio signed in. It lasts up to 12 hours.',
        '**dg_gallery_access:** lets you see the photos in an album you opened. It lasts up to 30 days.',
      ]]],
      ['Saved in your browser', [[
        '**Your favourites**, so your hearts are there next time on the same device',
        '**The album you opened with a code**, so you do not have to type it again',
        '**Studio page data**, so the studio pages open faster',
      ],
      'Your favourites stay on your device. We do not receive a list of them.']],
      ['Your choice', [
        'You can delete cookies and saved data in your browser settings. You may then need to sign in or open the album link again, and your favourites will be cleared. Because these are needed for the service, we do not show a cookie banner.',
      ]],
    ],
  },

  '/grievance': {
    title: 'Contact and grievances',
    intro: 'For questions, complaints, privacy requests, or to report a photo.',
    sections: [
      ['Grievance Officer', [
        `**${BUSINESS.owner}**, Founder, ${BUSINESS.name}, ${BUSINESS.place}`,
        `Email: ${MAIL}`,
        `Phone: ${CALL}`,
      ]],
      ['What to send', [[
        'Your name and how to reach you',
        'The album link, and which photo it is about, if there is one',
        'What happened and what you would like us to do',
      ],
      'Never send us your password.']],
      ['What happens next', [[
        'We confirm that we received your message within 48 hours.',
        'We aim to solve it as soon as we can, and always within one month.',
        'Reports about intimate photos, impersonation or a child at risk are handled first.',
      ]]],
      ['Copyright', [
        'If an album uses your work without permission, send the album link, the photo, proof that the work is yours, and your contact details. We will check it, tell the studio, and remove the photo where needed.',
      ]],
    ],
  },
};

export const LEGAL_LINKS = Object.entries(LEGAL).map(([href, p]) => [p.title, href]);
