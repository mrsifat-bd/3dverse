/* eslint-disable import/no-anonymous-default-export */
// Long page copy for server components only (never imported by client code).
// Links inside text use [label](/path); PolicyPage turns them into links.
export default {
  meta: {
    homeTitle: '3D Verse BD | 3D Printing in Bangladesh',
    homeDescription: '3D printed anatomical and bone models, Islamic décor, desk organisers and phone stands, made to order and delivered across Bangladesh.',
    notFoundTitle: 'Page not found',
    productTitle: '{name}',
    productDescription: '{name} price in Bangladesh: {price}. {summary}',
    shopTitle: 'Shop All 3D Printed Products',
    shopDescription: 'Browse all 3D Verse products: anatomical and bone models, Islamic décor, pen holders, phone stands and desk organisers. Search, filter and order online: delivery charge via bKash, product price cash on delivery.',
    categoryTitle: '3D Printed {name} in Bangladesh',
    categoryDescription: '3D printed {name}, made to order and delivered across Bangladesh. Order online with cash on delivery.',
    aboutTitle: 'About Us: 3D Printing Studio in Sylhet',
    aboutDescription: '3D Verse is a 3D printing studio in Sylhet: anatomical models, study aids, custom gifts and desk pieces, made to order. Delivery to all 64 districts, cash on delivery.',
    contactTitle: 'Contact Us | Custom 3D Printing in Sylhet, Bangladesh',
    contactDescription: 'Contact 3D Verse in Sylhet on WhatsApp, phone or email for custom 3D printing, anatomical models, personalised gifts and bulk orders. Delivery to all 64 districts.',
    faqTitle: 'FAQ: Ordering, Delivery & Payment',
    faqDescription: 'Answers about ordering 3D printed products from 3D Verse BD: delivery charges, bKash payment, cash on delivery, cancellation, timelines, tracking and returns.',
    trackTitle: 'Track Your Order',
    trackDescription: 'Check the status of your 3D Verse BD order with your order number and phone number.',
    shippingTitle: 'Shipping & Delivery Policy',
    shippingDescription: 'Delivery charges, zones and timelines for 3D Verse BD orders across Bangladesh. Delivery charge via bKash, product price cash on delivery.',
    refundTitle: 'Refund & Return Policy',
    refundDescription: 'How returns, reprints, cancellations and refunds work at 3D Verse BD for made-to-order 3D printed products.',
    privacyTitle: 'Privacy Policy',
    privacyDescription: 'What personal information 3D Verse BD collects, why, who it is shared with, and how to ask us to delete it.',
    termsTitle: 'Terms & Conditions',
    termsDescription: 'The terms for ordering made-to-order 3D printed products from 3D Verse BD.',
  },

  home: {
    popularTitle: 'Popular',
    popularBlurb: 'Our most-loved, best-selling prints. Start here.',
    chat: 'Chat with us',
    categoriesTitle: 'Shop by category',
    categoriesText: "Find exactly what you're looking for.",
    viewAll: 'View all',
    explore: 'Explore',
    aboutMore: 'More about us',
    trustDistricts: 'All 64 districts',
    trustCod: 'Cash on Delivery',
    trustReturns: 'Easy returns',
    trustWhatsapp: 'WhatsApp support',
    statPrinted: 'products printed',
    b2b: 'B2B & bulk orders',
    b2bMessage: 'Hi 3D Verse, I would like a quote for a B2B / bulk order.',
    featured: 'Featured products',
    aboutTitle: '3D Verse: 3D printing for all of Bangladesh',
    aboutText: 'We 3D print every item to order: medical and bone anatomy models, Islamic décor, pen holders, phone stands and desk pieces, or your own design. We deliver anywhere in Bangladesh by courier, and you pay for the product in cash on delivery.',
    allProducts: 'See all products',
    moreQuestions: 'More questions',
    brandTitle: 'Designed and printed with care, delivered nationwide',
    brandText: '3D Verse designs and 3D-prints made-to-order products for customers across Bangladesh.',
    ourStory: 'Our story',
    stepsTitle: 'Ordering is simple',
    step1: 'Browse and add products to your cart.',
    step2: 'Check out: add your address, then prepay only the delivery charge via bKash.',
    step3: 'We confirm your order and deliver. Pay for the product on delivery.',
  },

  // Bangla category descriptions live in content/bn.js; English uses the database text.
  categoryBlurbs: {},
  // Name used in a category's page title / description when the plain name reads badly there.
  categorySeoNames: { medical: 'Medical & Anatomy Models', bones: 'Human Bone Models' },

  category: {
    note: 'Made to order and delivered across Bangladesh. Order online: delivery charge via bKash, product price cash on delivery.',
    builderBadge: 'Interactive 3D',
    builderTitle: 'Build Your Own Human Skeleton',
    builderText: 'Explore individual bones, select your preferred configuration and build your own human skeleton with our interactive 3D builder.',
    builderCta: 'Open Skeleton Builder',
    builderSets: 'Half Set {half} · Full Set {full}',
    allBones: 'All bone products',
  },

  faqPage: {
    title: 'Frequently asked questions',
    intro: 'Ordering, delivery, payment, cancellation and returns.',
    more: 'More detail:',
  },

  about: {
    eyebrow: 'About 3D Verse',
    title: 'Made-to-order 3D prints, delivered across Bangladesh.',
    lead: '3D Verse is a 3D printing studio in Sylhet. We design and print anatomical models, study aids, personalised gifts and everyday pieces, each one made to order and delivered to all 64 districts.',
    statsLabel: '3D Verse in numbers',
    stats: [
      { value: 5000, suffix: '+', label: 'Products printed' },
      { value: 64, label: 'Districts we deliver to' },
      { text: '3-5', label: 'Days to your door' },
      { text: 'Sylhet', label: 'Where we design & print' },
    ],
    orderTitle: 'How ordering works',
    order: [
      { title: 'Order online', body: 'Add what you like to the cart and check out right here on the site.' },
      { title: 'Delivery charge in advance', body: 'Send only the delivery charge first, by bKash or bank transfer.' },
      { title: 'Cash on delivery', body: 'Pay the full product price in cash when the parcel reaches you.' },
    ],
    orderNote: 'We then confirm the lead time and delivery with you directly.',
    whatTitle: 'What we do',
    whatText: 'Four kinds of prints, one standard: clean geometry, exact sizes and a proper finish.',
    whatCta: 'See products',
    what: [
      { title: 'Medical & anatomical models', body: 'Skulls, bones and vertebrae for students and clinics.' },
      { title: 'Educational products', body: 'Hands-on models that make lessons easier to grasp.' },
      { title: 'Personalised products', body: 'Custom keepsakes and gifts, made for the person and the day.' },
      { title: 'Everyday useful prints', body: 'Desk, home and utility pieces you will actually use.' },
    ],
    teamTitle: 'People behind 3D Verse',
    teamText: 'The team designing, printing and standing behind every order.',
    roles: { md: 'Co-Founder & Managing Director', cofounder: 'Co-Founder', advisor: 'Chief Advisor' },
    processTitle: 'How we work',
    process: [
      { title: 'Order Confirmation', body: 'We confirm your order and finalise the required details.' },
      { title: '3D Design', body: 'Our designers prepare or refine the required design.' },
      { title: 'Production', body: 'The finalised design goes into 3D printing and production.' },
      { title: 'Post-Processing', body: 'The printed piece receives the necessary finishing.' },
      { title: 'Quality Check', body: 'Every finished product is checked before dispatch.' },
      { title: 'Delivery', body: 'The product is carefully packed and sent by courier anywhere in Bangladesh.' },
    ],
    journey: {
      eyebrow: 'From idea to reality',
      title: 'How we work',
      intro: 'Scroll through the six steps every order goes through, from the first confirmation to the courier at your door.',
      stepLabel: 'Step {n} of {total}',
      progressLabel: 'Journey progress',
      goToStep: 'Go to step {n}: {title}',
      scrollHint: 'Scroll to follow the journey',
      loading: 'Loading the 3D view…',
      fallback: 'The 3D view is not available on this device, so each step is shown as an illustration. Everything the steps say is written here.',
      reducedNote: 'Animations are reduced on your device, so the journey is shown as simple steps.',
      details: [
        'Once you confirm, your order joins our production queue and we check that we have everything we need to start.',
        'The 3D model is prepared or refined first. A separate step, slicing, then cuts it into the thin layers the printer will follow.',
        'The printer lays down melted filament one thin layer at a time until the object is complete.',
        'Support structures are removed and the surface gets the finishing that suits the product. Not every product needs the same treatment.',
        'Before packing, we look over the finished piece: its shape, its details and the surface.',
        'The product is packed with care and handed to the courier for delivery.',
      ],
      phases: [
        ['Order received', 'Details checked', 'Confirmed'],
        ['3D model', 'Slicing', 'Ready to print'],
        ['Print bed', 'Layer by layer', 'Print complete'],
        ['Raw print', 'Supports removed', 'Finished'],
        ['Measurements', 'Inspection points', 'Checked'],
        ['Packed', 'Labelled', 'On its way'],
      ],
      delivered: 'Delivered across Bangladesh.',
      ctaTitle: 'Ready to create something?',
      ctaButton: 'Browse the shop',
      credit: 'Skull model adapted from Z-Anatomy / BodyParts3D (CC BY-SA 4.0).',
    },
    valuesTitle: 'What we care about',
    values: ['Quality', 'Precision', 'Innovation', 'Thoughtful Design', 'Customer Satisfaction'],
    officeTitle: 'Serving customers across Bangladesh',
    officeText: "We print to order and deliver to every district by courier. Have an idea or a question? We're one message away.",
    contactUs: 'Contact us',
    followTitle: 'Follow our work',
    followText: 'See new prints, restocks and behind-the-scenes.',
  },

  contact: {
    eyebrow: 'Contact 3D Verse',
    title: "Have an idea? Let's make it real.",
    lead: "A custom print, an anatomical model or a bulk order: tell us what you need. We'll confirm the price and time, print it, and deliver it anywhere in Bangladesh.",
    chips: ['Delivery to all 64 districts', 'Cash on delivery', 'Talk to us on WhatsApp'],
    story: { name: '3D Verse', status: 'online', ask: 'Can you print a skull model for my class?', reply: "Yes! We'll confirm the price, and it reaches you in 3-5 days.", stages: ['Design', 'Print', 'Deliver'], printing: 'Printing', delivered: 'Delivered' },
    startWhatsapp: 'Start on WhatsApp',
    sendEmail: 'Send an email',
    waHello: 'Hello 3D Verse,',
    waIdea: 'Hello 3D Verse, I have an idea I would like to make.',
    waMake: 'Hello 3D Verse, I would like to make something.',
    helpTitle: 'What can we help you make?',
    helpText: "Choose what you're looking for and we'll take it from there.",
    services: [
      { title: 'Custom 3D Printing', desc: "Have a model, idea or reference? Let's turn it into a physical piece.", cta: 'Start a custom order', wa: 'Hello 3D Verse, I would like to start a custom 3D printing order.' },
      { title: 'Medical & Anatomy', desc: 'Anatomical models, bones, vertebrae and study pieces for students and clinics.', cta: 'Ask about models', wa: 'Hello 3D Verse, I would like to ask about your medical / anatomical models.' },
      { title: 'Bulk & Business', desc: 'Need multiple pieces for a business, event, institution or project?', cta: 'Discuss a bulk order', wa: 'Hello 3D Verse, I would like to discuss a bulk / business order.' },
      { title: 'Something Else', desc: "Not sure which category fits? Tell us what you're trying to make.", cta: 'Talk to us', wa: "Hello 3D Verse, I have an idea I'd like to make. Can you help?" },
    ],
    directTitle: 'Prefer a direct conversation?',
    email: 'Email',
    office: 'Main office',
    call: 'Call',
    directCall: 'Prefer to talk? Give us a call.',
    directCallCta: 'Call now',
    copy: 'Copy',
    copied: 'Copied',
    directWhatsapp: 'Fastest way to discuss a custom idea or ask a question.',
    directWhatsappCta: 'Message us',
    directEmail: 'For detailed inquiries, business communication and collaboration.',
    directEmailCta: 'Send email',
    directOffice: 'Our main office and print studio. We deliver across Bangladesh.',
    directOfficeCta: 'View location',
    followTitle: 'Follow 3D Verse',
    followText: 'New prints, restocks and behind-the-scenes.',
    formTitle: "Tell us what you're working on.",
    formText: "Send us a few details and we'll help you figure out the next step. The form opens WhatsApp with everything filled in; just press send.",
    formPoints: [
      'Custom prints, designs, medical models and bulk orders.',
      'Share size, colour, quantity and a reference.',
      'We reply with design, pricing and lead time.',
    ],
    processTitle: 'How a custom order works',
    processLink: 'See how we make every piece',
    process: [
      { title: 'Send your idea', body: 'A photo, sketch, 3D file or just a description, on WhatsApp.' },
      { title: 'Get the price and time', body: 'We confirm the design, size, price and delivery time with you.' },
      { title: 'Printed and delivered', body: 'We print, finish and check it, then send it to your door.' },
    ],
    officeTitle: 'Made in Sylhet, delivered everywhere',
    officeText: 'Our studio is in Sylhet. We design and print here and send parcels by courier to every district of Bangladesh.',
    mapTitle: 'Map of Bangladesh: parcels from our Sylhet studio to the rest of the country',
    mapCta: 'Open in Google Maps',
    cities: { sylhet: 'Sylhet', dhaka: 'Dhaka', chattogram: 'Chattogram', khulna: 'Khulna', rajshahi: 'Rajshahi', barishal: 'Barishal', rangpur: 'Rangpur', mymensingh: 'Mymensingh' },
    faqs: [
      { q: 'How do I order a product from the shop?', a: 'Add it to your cart and check out on the site. You pay the delivery charge in advance by bKash or bank transfer, and the product price in cash on delivery.' },
      { q: 'How do I place a custom order?', a: "Send us your idea, reference or requirements through WhatsApp. We'll discuss the design, material, size, pricing and lead time with you." },
      { q: 'Can you print a model I already have?', a: 'If you have a 3D model, send it to us so we can check whether it is suitable for printing.' },
      { q: 'Can you create the 3D model for me?', a: 'For custom projects, our design team can prepare or refine the required 3D design depending on the project.' },
      { q: 'Do you accept bulk orders?', a: 'Yes. Contact us with the required quantity and project details so we can discuss pricing and production.' },
      { q: 'Do you deliver all over Bangladesh?', a: 'Yes. We deliver to every district by courier. The delivery charge is shown at checkout once you choose your thana.' },
      { q: "What's the fastest way to contact you?", a: 'For products in the shop, order directly on the site. For custom projects or questions, WhatsApp is the fastest way to reach us.' },
    ],
    ctaTitle: "Let's turn your idea into something real.",
    ctaText: "Have a product in mind? Send us a message and let's figure it out together.",
    ctaWhatsapp: 'Message 3D Verse on WhatsApp',
  },

  policy: {
    updated: 'Last updated: {date}',
    questions: 'Questions?',
    see: 'See the [FAQ](/faq), or [contact us](/contact).',
    related: 'Related:',
    shipping: 'Shipping',
    refunds: 'Refunds & returns',
    privacy: 'Privacy',
    terms: 'Terms',
  },

  policies: {
    shipping: {
      title: 'Shipping & Delivery Policy',
      updated: '17 October 2026',
      intro: 'Every product is 3D printed after you order, then sent by courier anywhere in Bangladesh. Here is how delivery works, what it costs and how long it takes.',
      sections: [
        {
          heading: 'Delivery charges',
          body: [
            'The delivery charge depends on where you are and how heavy the parcel is. The exact amount is shown at checkout after you choose your police station (thana).',
            [
              'Sylhet city (Sylhet Sadar and Dakshin Surma thana): ৳70 up to 1 kg, ৳160 up to 2 kg, ৳190 up to 3 kg.',
              'Everywhere else in Bangladesh: ৳120 up to 1 kg, ৳210 up to 2 kg, ৳240 up to 3 kg.',
              'Above 3 kg: ৳30 for each extra kg.',
            ],
            'Parcel weight is the printed weight of your products plus about 80 g of packaging per item.',
          ],
        },
        {
          heading: 'How you pay',
          body: [
            'You pay only the delivery charge in advance, by bKash Send Money, during checkout. The product price is paid in cash to the courier when your parcel arrives (cash on delivery).',
            'We check every bKash payment by hand before we start printing. If something does not match, we contact you on the phone number you gave.',
          ],
        },
        {
          heading: 'How long it takes',
          body: [
            [
              'Printing: usually 1–3 working days after your payment is verified. Large models and full bone sets can take longer; we tell you when we confirm the order.',
              'Courier: usually 1–2 days inside Sylhet and 2–3 days to other districts.',
            ],
            'Delays can happen during holidays, bad weather or courier backlogs. We will keep you informed.',
          ],
        },
        {
          heading: 'Courier and tracking',
          body: [
            'Orders are delivered by Steadfast Courier. Once your parcel is handed over, a tracking code appears on your order.',
            'You can check your order any time on the [Track order](/track) page with your order number and phone number, or under [My Orders](/account/orders) when you are logged in.',
          ],
        },
        {
          heading: 'At delivery',
          body: [
            'Please check the parcel in front of the delivery person before you pay. If it is damaged, you can refuse it and tell us right away.',
            'If a parcel is refused or cannot be delivered because the address or phone number was wrong, the delivery charge cannot be refunded, because the courier has already been paid.',
          ],
        },
      ],
    },

    refund: {
      title: 'Refund & Return Policy',
      updated: '19 October 2026',
      intro: 'Every item is printed specially for you, so returns work a little differently from a regular shop. We always make it right when something is our fault.',
      sections: [
        {
          heading: 'Damaged, wrong or faulty items',
          body: [
            'If your product arrives broken, is not what you ordered, or has a clear printing defect, tell us within 48 hours of delivery. Send your order number with clear photos or an unboxing video.',
            'We will reprint and resend the item at no cost to you. If a reprint is not possible, we refund what you paid for that item.',
          ],
        },
        {
          heading: 'Cancelling an order',
          body: [
            [
              'Before we verify your bKash payment: you can cancel the order yourself from [My Orders](/account/orders).',
              'Before printing starts: cancel any time by contacting us. The bKash delivery charge is refunded in full.',
              'After printing has started: the order can no longer be cancelled, because the item is being made for you.',
            ],
            'If we cannot make or deliver your order for any reason, we cancel it and refund the delivery charge in full.',
          ],
        },
        {
          heading: 'Change of mind',
          body: [
            'Because products are made to order, we cannot accept returns just because you changed your mind, chose the wrong size or colour, or no longer need the item. Please check the product details, size and colour before ordering, and ask us if anything is unclear.',
          ],
        },
        {
          heading: 'What is normal for 3D prints',
          body: [
            'Fine layer lines, small surface marks and slight colour differences from photos are a normal part of 3D printing and are not defects. Some product photos are digital renders, so the printed item can look slightly different in colour and finish.',
          ],
        },
        {
          heading: 'How refunds are paid',
          body: [
            'Refunds are sent by bKash to the number you paid from, usually within 3 working days after we approve them. If you already paid the product price in cash, that amount is refunded by bKash too.',
          ],
        },
      ],
    },

    privacy: {
      title: 'Privacy Policy',
      updated: '17 October 2026',
      intro: 'We collect only what we need to take and deliver your orders. We never sell your information.',
      sections: [
        {
          heading: 'What we collect',
          body: [
            [
              'Account details: your email address, name and profile picture if you add one, or the basic profile Google or Facebook shares when you log in with them.',
              'Order details: name, phone number, delivery address, police station (thana), order notes and the bKash transaction ID for your delivery charge.',
              'Reviews you write, including any photo you attach.',
              'Your email address if you subscribe to offers.',
              'Basic, non-personal visit data: approximate city or country, device type and browser, and which products are viewed. A random visitor ID is kept in your browser to count visits.',
            ],
          ],
        },
        {
          heading: 'Why we use it',
          body: [
            ['To process, verify and deliver your orders and keep you updated about them.', 'To answer your questions and handle returns.', 'To improve the shop, for example knowing which products people look at.', 'To send offers, only if you subscribed. You can unsubscribe at any time.'],
          ],
        },
        {
          heading: 'Who we share it with',
          body: [
            'Only the services needed to run the shop:',
            [
              'Steadfast Courier, which receives your name, phone, address and the cash-on-delivery amount to deliver your parcel.',
              'Supabase and Vercel, which host our database and website.',
              'Our email provider, which sends order emails.',
              'Google or Facebook, only if you choose to log in with them.',
            ],
            'We do not sell or rent your information, and we do not share it for advertising.',
          ],
        },
        {
          heading: 'Cookies and browser storage',
          body: ['We use your browser storage to keep you logged in, remember your theme and language, and count visits. We do not use advertising cookies.'],
        },
        {
          heading: 'How long we keep it',
          body: ['Order records, including cancelled orders, are kept for our accounts and for warranty or delivery questions. You can ask us to delete your account and personal details at any time; we only keep what we must keep for completed orders.'],
        },
        {
          heading: 'Your choices',
          body: ['To see, correct or delete your information, email {email} or call {phone}. We reply within a few working days.'],
        },
      ],
    },

    terms: {
      title: 'Terms & Conditions',
      updated: '19 October 2026',
      intro: 'These terms apply when you use 3dversebd.com or order from 3D Verse BD. By placing an order you agree to them.',
      sections: [
        {
          heading: 'Orders and prices',
          body: [
            'All prices are in Bangladeshi Taka (৳). Products are made to order. Your order is confirmed once we have verified your bKash delivery-charge payment. Until then you can cancel it yourself from My Orders, and we may cancel it, for example if a product cannot be made.',
            'If a price on the site is clearly wrong, we will contact you before printing and you can cancel at no cost.',
          ],
        },
        {
          heading: 'Payment',
          body: ['You pay the delivery charge in advance by bKash and the product price in cash on delivery. A transaction ID that matches the format is not proof of payment; we check each payment by hand.'],
        },
        {
          heading: 'Products',
          body: [
            'Sizes and weights are approximate. Colours on screen and in photos, some of which are digital renders, can differ slightly from the printed item. Fine layer lines are normal for 3D printing.',
            'Medical and anatomical models are for education, study and display only. They are not medical devices and must not be used for diagnosis or treatment.',
          ],
        },
        {
          heading: 'Custom orders',
          body: ['For custom prints you must own, or have permission to use, any design, logo or file you send us. We may refuse designs that infringe someone else’s rights or are unsafe or illegal.'],
        },
        {
          heading: 'Delivery, returns and privacy',
          body: ['Delivery is covered in our [Shipping policy](/shipping-policy), returns and refunds in our [Refund policy](/refund-policy), and your data in our [Privacy policy](/privacy-policy).'],
        },
        {
          heading: 'Liability',
          body: ['Our responsibility for any order is limited to the amount you paid for it. Nothing in these terms takes away rights you have under the laws of Bangladesh.'],
        },
        {
          heading: 'Changes',
          body: ['We may update these terms. The version on this page when you place your order applies to that order. If the English and Bangla versions differ, the English version applies.'],
        },
      ],
    },
  },
}
