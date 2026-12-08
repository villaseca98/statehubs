import { useI18n } from './index';

// The virtual tour: the public buyer page, the owner portal, and the
// "Tour & report" tab inside each property.
const en = {
 // Viewer
 drag: 'Drag to look around', enter: (r: string) => `Go to ${r}`, plan: 'Floor plan', rooms: 'Rooms', fullscreen: 'Full screen', exitFullscreen: 'Exit full screen',
 noWebgl: 'Your browser cannot show 360° views. Scroll the photo sideways.', noImage: 'No photo for this room yet', loadingRoom: 'Loading room…', you: 'You are here',
 zoomIn: 'Zoom in', zoomOut: 'Zoom out', autoplay: 'Auto tour', stop: 'Stop',
 // Public page
 virtualTour: 'Virtual tour', by: (a: string) => `Presented by ${a}`, price: 'Price', perMonth: '/month', mortgageHint: 'Indicative mortgage, 20% down, 30 years at 3%',
 m2: 'm²', beds: (n: number) => `${n} ${n === 1 ? 'bedroom' : 'bedrooms'}`, baths: (n: number) => `${n} ${n === 1 ? 'bathroom' : 'bathrooms'}`, floor: 'Floor', lift: 'Lift', terrace: 'Terrace', energy: 'Energy rating', fees: 'Community fees', ibi: 'Property tax (IBI)',
 askAgent: (n: string) => `Ask ${n}`, bookViewing: 'Book a viewing', notFound: 'This tour is not available', notFoundHelp: 'The link may have expired or the agency unpublished it.',
 demoBanner: 'Demo: a sample flat drawn in your browser. Your agency\'s tours use real 360° photos.', poweredBy: 'Tour by StateHubs',
 // Chat
 welcome: (n: string, title: string) => `Hi, I'm ${n}. Look around ${title} and ask me anything: costs, light, the area or a viewing.`,
 placeholder: 'Write your question…', send: 'Send', thinking: 'Writing…', aiOff: 'The assistant is not available right now. Book a viewing and the agent will call you.',
 chatError: 'I could not answer that. Try again or book a viewing.', rateLimited: 'Too many messages. Give it a few minutes or book a viewing.',
 suggestions: ['How much are the community fees?', 'What would the mortgage be?', 'Does it get sun?', 'Can I see it this week?'],
 bookedChat: (s: string) => `Viewing booked: ${s}`, assistantLabel: 'Virtual assistant', aiNote: 'Answers come from the listing data. The agent confirms anything important.',
 // Booking
 pickSlot: 'Choose a time', name: 'Name', phone: 'Phone', email: 'Email (optional)', confirm: 'Book viewing', booking: 'Booking…', noSlots: 'No free slots this week. Leave your phone and the agent will call you.',
 booked: 'Done! Your viewing is requested. The agent will confirm it by phone.', bookError: 'That time was just taken. Choose another.', needContact: 'Add your name and a valid phone.', close: 'Close',
 privacy: 'We only use your details to arrange this viewing.',
 // Owner
 ownerTitle: 'Weekly report for the owner', ownerIntro: 'What happened with your home on StateHubs this week.', visitors: 'Virtual visits', avgTime: 'Average time', questions: 'Questions answered',
 qualifiedLeads: 'Qualified buyers', viewingsBooked: 'Viewings booked', vsLastWeek: (n: number) => n === 0 ? 'Same as last week' : `${n > 0 ? '+' : ''}${n}% vs last week`,
 attention: 'Where buyers spend their time', topQuestions: 'What buyers ask', nextViewings: 'Upcoming viewings', noViewings: 'No viewings booked yet.', noQuestions: 'No questions yet.',
 topic: { price: 'Price and offers', costs: 'Fees and taxes', mortgage: 'Mortgage', parking: 'Parking', light: 'Light and orientation', viewing: 'Viewings', area: 'The area', condition: 'Condition and renovation', other: 'Other' } as Record<string, string>,
 insight: 'Reading', ownerFooter: 'Your agency updates this report automatically. Ask them anything.', minutes: (s: number) => s >= 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} s`,
 weekOf: (a: string, b: string) => `${a} – ${b}`,
 // CRM tab
 tab: 'Tour & report', editorTitle: 'Virtual tour', editorHelp: 'Draw the rooms on the floor plan, add a 360° photo (or a normal photo) to each one and place the doors. Buyers walk through it and the assistant answers them.',
 uploadPlan: 'Upload floor plan', changePlan: 'Change plan', noPlan: 'No plan yet: draw rooms on the grid or upload the plan image.', addRoom: 'Add room', drawHint: 'Drag on the plan to draw a room.',
 roomName: 'Room name', roomNote: 'Note for buyers (what the assistant should know)', photo360: '360° photo', normalPhoto: 'Normal photo', uploadImage: 'Upload image', chooseFromGallery: 'From the gallery',
 placeDoors: 'Doors', placeDoor: (r: string) => `Place door to ${r}`, clickToPlace: 'Click where the door is in the panorama.', removeDoor: 'Remove door', deleteRoom: 'Delete room', startHere: 'Tour starts here',
 save: 'Save changes', saved: 'Tour saved.', unsaved: 'Unsaved changes', publish: 'Publish tour', unpublish: 'Unpublish', published: 'Published', draft: 'Draft', needImage: 'Add a photo to at least one room to publish.',
 buyerLink: 'Buyer link', ownerLink: 'Owner report link', copy: 'Copy', copied: 'Copied', open: 'Open', agentName: 'Assistant name', welcomeMsg: 'Welcome message (optional)',
 sampleRooms: 'Use a sample flat', sampleHelp: 'Fills the tour with a sample flat so you can try it. Replace the photos with yours.', preview: 'Preview', edit: 'Edit',
 serverOnly: 'Publishing needs a StateHubs account with a server. In demo mode you can design and preview the tour.', uploadError: 'Upload failed. Use JPG, PNG or WebP up to 12 MB.',
 insightsTitle: 'This week in the tour', noData: 'No visits yet. Share the buyer link in your listings, WhatsApp and Instagram.', tips: '360° photos: any 360 camera or the Google Street View app (2:1 JPG).',
 rooms360: (n: number) => `${n} ${n === 1 ? 'room' : 'rooms'}`, readOnly: 'You can view this tour but not change it.',
};
type Text = typeof en;
const es: Text = {
 drag: 'Arrastra para mirar alrededor', enter: (r: string) => `Ir a ${r}`, plan: 'Plano', rooms: 'Estancias', fullscreen: 'Pantalla completa', exitFullscreen: 'Salir de pantalla completa',
 noWebgl: 'Tu navegador no puede mostrar vistas 360°. Desliza la foto hacia los lados.', noImage: 'Esta estancia aún no tiene foto', loadingRoom: 'Cargando estancia…', you: 'Estás aquí',
 zoomIn: 'Acercar', zoomOut: 'Alejar', autoplay: 'Recorrido automático', stop: 'Parar',
 virtualTour: 'Tour virtual', by: (a: string) => `Te lo enseña ${a}`, price: 'Precio', perMonth: '/mes', mortgageHint: 'Hipoteca orientativa, 20 % de entrada, 30 años al 3 %',
 m2: 'm²', beds: (n: number) => `${n} ${n === 1 ? 'habitación' : 'habitaciones'}`, baths: (n: number) => `${n} ${n === 1 ? 'baño' : 'baños'}`, floor: 'Planta', lift: 'Ascensor', terrace: 'Terraza', energy: 'Certificado energético', fees: 'Comunidad', ibi: 'IBI',
 askAgent: (n: string) => `Pregunta a ${n}`, bookViewing: 'Reservar visita', notFound: 'Este tour no está disponible', notFoundHelp: 'Puede que el enlace haya caducado o que la agencia lo haya despublicado.',
 demoBanner: 'Demo: un piso de ejemplo dibujado en tu navegador. Los tours de tu agencia usan fotos 360° reales.', poweredBy: 'Tour de StateHubs',
 welcome: (n: string, title: string) => `Hola, soy ${n}. Recorre ${title} y pregúntame lo que quieras: gastos, luz, la zona o una visita.`,
 placeholder: 'Escribe tu pregunta…', send: 'Enviar', thinking: 'Escribiendo…', aiOff: 'El asistente no está disponible ahora. Reserva una visita y el agente te llamará.',
 chatError: 'No he podido responder. Inténtalo otra vez o reserva una visita.', rateLimited: 'Demasiados mensajes. Espera unos minutos o reserva una visita.',
 suggestions: ['¿Cuánto es la comunidad?', '¿Cuánto pagaría de hipoteca?', '¿Le da el sol?', '¿Puedo verlo esta semana?'],
 bookedChat: (s: string) => `Visita reservada: ${s}`, assistantLabel: 'Asistente virtual', aiNote: 'Responde con los datos del anuncio. El agente confirma lo importante.',
 pickSlot: 'Elige una hora', name: 'Nombre', phone: 'Teléfono', email: 'Correo (opcional)', confirm: 'Reservar visita', booking: 'Reservando…', noSlots: 'No hay huecos libres esta semana. Deja tu teléfono y el agente te llamará.',
 booked: '¡Hecho! Tu visita está solicitada. El agente te la confirmará por teléfono.', bookError: 'Esa hora se acaba de ocupar. Elige otra.', needContact: 'Pon tu nombre y un teléfono válido.', close: 'Cerrar',
 privacy: 'Solo usamos tus datos para organizar esta visita.',
 ownerTitle: 'Informe semanal para el propietario', ownerIntro: 'Lo que ha pasado con tu casa en StateHubs esta semana.', visitors: 'Visitas virtuales', avgTime: 'Tiempo medio', questions: 'Preguntas respondidas',
 qualifiedLeads: 'Compradores cualificados', viewingsBooked: 'Visitas reservadas', vsLastWeek: (n: number) => n === 0 ? 'Igual que la semana pasada' : `${n > 0 ? '+' : ''}${n} % frente a la semana pasada`,
 attention: 'Dónde se paran los compradores', topQuestions: 'Lo que preguntan', nextViewings: 'Próximas visitas', noViewings: 'Aún no hay visitas reservadas.', noQuestions: 'Aún no hay preguntas.',
 topic: { price: 'Precio y ofertas', costs: 'Gastos e impuestos', mortgage: 'Hipoteca', parking: 'Garaje', light: 'Luz y orientación', viewing: 'Visitas', area: 'La zona', condition: 'Estado y reformas', other: 'Otras' },
 insight: 'Lectura', ownerFooter: 'Tu agencia actualiza este informe sola. Pregúntale lo que necesites.', minutes: (s: number) => s >= 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} s`,
 weekOf: (a: string, b: string) => `${a} – ${b}`,
 tab: 'Tour e informe', editorTitle: 'Tour virtual', editorHelp: 'Dibuja las estancias sobre el plano, pon una foto 360° (o una foto normal) en cada una y coloca las puertas. Los compradores lo recorren y el asistente les responde.',
 uploadPlan: 'Subir plano', changePlan: 'Cambiar plano', noPlan: 'Sin plano: dibuja las estancias en la cuadrícula o sube la imagen del plano.', addRoom: 'Añadir estancia', drawHint: 'Arrastra sobre el plano para dibujar una estancia.',
 roomName: 'Nombre de la estancia', roomNote: 'Nota para compradores (lo que el asistente debe saber)', photo360: 'Foto 360°', normalPhoto: 'Foto normal', uploadImage: 'Subir imagen', chooseFromGallery: 'De la galería',
 placeDoors: 'Puertas', placeDoor: (r: string) => `Colocar puerta a ${r}`, clickToPlace: 'Haz clic donde está la puerta en la panorámica.', removeDoor: 'Quitar puerta', deleteRoom: 'Borrar estancia', startHere: 'El tour empieza aquí',
 save: 'Guardar cambios', saved: 'Tour guardado.', unsaved: 'Cambios sin guardar', publish: 'Publicar tour', unpublish: 'Despublicar', published: 'Publicado', draft: 'Borrador', needImage: 'Pon una foto en al menos una estancia para publicar.',
 buyerLink: 'Enlace para compradores', ownerLink: 'Enlace del informe del propietario', copy: 'Copiar', copied: 'Copiado', open: 'Abrir', agentName: 'Nombre del asistente', welcomeMsg: 'Mensaje de bienvenida (opcional)',
 sampleRooms: 'Usar un piso de ejemplo', sampleHelp: 'Rellena el tour con un piso de ejemplo para probarlo. Luego cambia las fotos por las tuyas.', preview: 'Vista previa', edit: 'Editar',
 serverOnly: 'Para publicar hace falta una cuenta de StateHubs con servidor. En modo prueba puedes diseñar el tour y verlo.', uploadError: 'No se pudo subir. Usa JPG, PNG o WebP de hasta 12 MB.',
 insightsTitle: 'Esta semana en el tour', noData: 'Aún no hay visitas. Comparte el enlace en tus anuncios, WhatsApp e Instagram.', tips: 'Fotos 360°: cualquier cámara 360 o la app Google Street View (JPG 2:1).',
 rooms360: (n: number) => `${n} ${n === 1 ? 'estancia' : 'estancias'}`, readOnly: 'Puedes ver este tour pero no cambiarlo.',
};
export type TourText = Text;
export function useTourText(): Text { return useI18n().language === 'es' ? es : en; }
