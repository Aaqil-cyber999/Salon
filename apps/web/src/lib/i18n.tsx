import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type Lang = "en" | "si" | "ta";

const STORAGE_KEY = "bb-lang";

export const languageNames: Record<Lang, string> = {
  en: "English",
  si: "සිංහල",
  ta: "தமிழ்",
};

type Vars = Record<string, string | number>;
type Dict = Record<string, string>;

/* Dictionaries are keyed by the English source string, so a missing key simply
 * falls back to English instead of showing a raw identifier. */
const si: Dict = {
  Language: "භාෂාව",
  "Change language": "භාෂාව වෙනස් කරන්න",
  "Try again": "නැවත උත්සාහ කරන්න",
  Retry: "නැවත උත්සාහ කරන්න",
  Refresh: "යාවත්කාලීන කරන්න",
  Back: "ආපසු",
  Close: "වසන්න",
  Cancel: "අවලංගු කරන්න",
  Today: "අද",
  Tomorrow: "හෙට",
  Morning: "උදෑසන",
  Afternoon: "දහවල්",
  Evening: "සන්ධ්‍යා",
  "Find my booking": "මගේ වෙන් කිරීම සොයන්න",
  "Find a booking": "වෙන් කිරීමක් සොයන්න",
  "Sign in": "පිවිසෙන්න",
  "Sign out": "ඉවත් වන්න",
  Home: "මුල් පිටුව",
  "Go back": "ආපසු යන්න",
  "Back to home": "මුල් පිටුවට",
  "Book a barbershop near you": "ඔබ අසල බාබර් සාප්පුවක් වෙන් කරන්න",
  "Find your barber.": "ඔබේ කොණ්ඩා කපන්නා සොයන්න.",
  "Grab your slot.": "ඔබේ වේලාව ගන්න.",
  "See real availability from local shops, pick your service and time, then pay at the shop. Booking takes less than a minute.":
    "ඔබ අසල සාප්පුවල සැබෑ ලබා ගැනීමේ හැකියාව බලන්න, සේවාව සහ වේලාව තෝරන්න, පසුව සාප්පුවේදී ගෙවන්න. වෙන් කිරීමට විනාඩියකටත් අඩු කාලයක් ගතවේ.",
  "Search a shop or city": "සාප්පුවක් හෝ නගරයක් සොයන්න",
  "Your favourites: {names}": "ඔබේ ප්‍රියතම: {names}",
  "Search shops by name or city": "නම හෝ නගරය අනුව සාප්පු සොයන්න",
  "Find shops": "සාප්පු සොයන්න",
  "Live availability": "සජීවී ලබා ගැනීමේ හැකියාව",
  "Pay at the shop": "සාප්පුවේදී ගෙවන්න",
  "No app needed": "යෙදුමක් අවශ්‍ය නැත",
  "Your favourites": "ඔබේ ප්‍රියතම",
  "+{count} more": "+{count} තව",
  "Open today": "අද විවෘතයි",
  "Today · available": "අද · ලබා ගත හැක",
  "{count} slots": "වේලාවන් {count}",
  Book: "වෙන් කරන්න",
  "Instant confirmation": "ක්ෂණික තහවුරු කිරීම",
  "Free to book": "නොමිලේ වෙන් කරන්න",
  "Try the demo shop": "ආදර්ශන සාප්පුව උත්සාහ කරන්න",
  Barbershops: "බාබර් සාප්පු",
  "Shops matching “{query}”": "“{query}” සමඟ ගැලපෙන සාප්පු",
  "Book with a local shop": "ඔබේ ප්‍රදේශයේ සාප්පුවකින් වෙන් කරන්න",
  "Swipe to browse · tap a shop to book":
    "ස්වයිප් කර බලන්න · වෙන් කිරීමට සාප්පුවක් තට්ටු කරන්න",
  "{count} shops taking bookings": "වෙන් කිරීම් ලබා ගන්නා සාප්පු {count}ක්",
  "{count} shop taking bookings": "වෙන් කිරීම් ලබා ගන්නා සාප්පු {count}ක්",
  "Saved on this device": "මෙම උපාංගයේ සුරකින ලදි",
  "Remove {name} from favourites": "{name} ප්‍රියතමවලින් ඉවත් කරන්න",
  "We could not load shops right now.": "දැන් සාප්පු පූරණය කළ නොහැකි විය.",
  "No shops matched your search. Try another name or city.":
    "ඔබේ සෙවුමට සාප්පු නොගැලපුණි. වෙනත් නමක් හෝ නගරයක් උත්සාහ කරන්න.",
  "No shops are listed yet. Check back soon.":
    "තවම සාප්පු ලැයිස්තුගත කර නැත. ටික වේලාවකින් නැවත බලන්න.",
  "Location not listed": "ස්ථානය සඳහන් කර නැත",
  "Book now": "දැන් වෙන් කරන්න",
  "Pick a shop": "සාප්පුවක් තෝරන්න",
  "Browse barbershops near you.": "ඔබ අසල බාබර් සාප්පු බලන්න.",
  "Choose service & time": "සේවාව සහ වේලාව තෝරන්න",
  "See live slots and pick a barber.":
    "සජීවී වේලාවන් බලා කොණ්ඩා කපන්නෙක් තෝරන්න.",
  "No app and no online payment.": "යෙදුමක් නැත, අන්තර්ජාල ගෙවීමක් නැත.",
  "Browse shops": "සාප්පු බලන්න",
  "How booking works": "වෙන් කිරීම කරන ආකාරය",
  "List your shop": "ඔබේ සාප්පුව ලැයිස්තුගත කරන්න",
  "Shop sign in": "සාප්පු පිවිසුම",
  "Put your barbershop online — without the paperwork.":
    "ඔබේ බාබර් සාප්පුව අන්තර්ජාලයට ගන්න — කොළ පත්‍ර පිරවීමකින් තොරව.",
  "bookbarber.lk is a booking app made for Sri Lankan barbershops. Your customers book from any phone, your chair stays full, and you run the day from one simple dashboard.":
    "bookbarber.lk ශ්‍රී ලංකාවේ බාබර් සාප්පු සඳහා සාදන ලද වෙන් කිරීමේ යෙදුමකි. ඔබේ පාරිභෝගිකයින් ඕනෑම දුරකථනයකින් වෙන් කරයි, ඔබේ පුටුව පිරී තිබේ, ඔබ දවස පාලනය කරන්නේ එක් සරල උපකරණ පුවරුවකිනි.",
  "Register your shop": "ඔබේ සාප්පුව ලියාපදිංචි කරන්න",
  "Chat on WhatsApp": "WhatsApp හි කතා කරන්න",
  "Prefer to talk first? Call us — we can set it up with you.":
    "මුලින් කතා කිරීමට කැමතිද? අපට කතා කරන්න — අපි ඔබ සමඟ එය සකසන්නෙමු.",
  "What you get": "ඔබට ලැබෙන දේ",
  "Online bookings, 24/7": "අන්තර්ජාල වෙන් කිරීම්, 24/7",
  "Customers see your real free times and book in under a minute. No calls while you are cutting.":
    "පාරිභෝගිකයින්ට ඔබේ සැබෑ නිදහස් වේලාවන් පෙනේ, විනාඩියකින් වෙන් කරයි. ඔබ කපන අතරතුර දුරකථන ඇමතුම් නැත.",
  "Give walk-ins a live token and an honest wait time, so nobody crowds the door.":
    "පැමිණෙන අමුත්තන්ට සජීවී ටෝකනයක් සහ සැබෑ රැඳී සිටීමේ වේලාවක් දෙන්න, දොර ළඟ කිසිවෙක් රැස් නොවේ.",
  "Automatic reminders": "ස්වයංක්‍රීය මතක් කිරීම්",
  "A day before and an hour before, customers get a reminder with your shop name and time.":
    "දිනකට පෙර සහ පැයකට පෙර, පාරිභෝගිකයින්ට ඔබේ සාප්පු නම සහ වේලාව සමඟ මතක් කිරීමක් ලැබේ.",
  "No card fees, no payout delays. Customers pay you directly, the way you already work.":
    "කාඩ් ගාස්තු නැත, ගෙවීම් ප්‍රමාද නැත. පාරිභෝගිකයින් ඔබට සෘජුවම ගෙවයි, ඔබ දැනටමත් වැඩ කරන ආකාරයටම.",
  "One link for everything": "සියල්ලට එක් සබැඳියක්",
  "Share your shop link on WhatsApp, Instagram or Google. It works without customers installing an app.":
    "ඔබේ සාප්පු සබැඳිය WhatsApp, Instagram හෝ Google හි බෙදාගන්න. පාරිභෝගිකයින් යෙදුමක් ස්ථාපනය නොකර වැඩ කරයි.",
  "Your own dashboard": "ඔබේම උපකරණ පුවරුව",
  "See today's chair, upcoming bookings, your barbers, services and hours from your phone.":
    "අදේ පුටුව, ඉදිරි වෙන් කිරීම්, ඔබේ කොණ්ඩා කපන්නන්, සේවා සහ වේලාවන් ඔබේ දුරකථනයෙන් බලන්න.",
  "How it works": "එය ක්‍රියා කරන ආකාරය",
  "Create the shop, add your services, barbers and opening hours. It takes a few minutes.":
    "සාප්පුව සාදන්න, ඔබේ සේවා, කොණ්ඩා කපන්නන් සහ විවෘත වේලාවන් එකතු කරන්න. විනාඩි කිහිපයක් ගතවේ.",
  "Share your booking link": "ඔබේ වෙන් කිරීමේ සබැඳිය බෙදාගන්න",
  "Put it on WhatsApp, social media or a QR code at the counter. Customers book from any phone.":
    "එය WhatsApp, සමාජ මාධ්‍ය හෝ කවුන්ටරයේ QR කේතයක තබන්න. පාරිභෝගිකයින් ඕනෑම දුරකථනයකින් වෙන් කරයි.",
  "Run your day": "ඔබේ දවස පවත්වන්න",
  "Bookings, walk-ins and reminders land in one place. You keep serving; the app keeps the schedule.":
    "වෙන් කිරීම්, පැමිණෙන අමුත්තන් සහ මතක් කිරීම් එක තැනකට එයි. ඔබ සේවය කරන්න; යෙදුම කාලසටහන තබා ගනී.",
  "Register or ask anything": "ලියාපදිංචි වන්න හෝ ඕනෑම දෙයක් අසන්න",
  "WhatsApp or call": "WhatsApp හෝ ඇමතුම",
  WhatsApp: "WhatsApp",
  "Another number": "වෙනත් අංකයක්",
  "Send email": "විද්‍යුත් තැපෑල යවන්න",
  "Already set up your shop?": "ඔබේ සාප්පුව දැනටමත් සකසා තිබේද?",
  "Open your dashboard from the sign-in page.":
    "පිවිසුම් පිටුවෙන් ඔබේ උපකරණ පුවරුව විවෘත කරන්න.",
  "Your next cut is one tap away. Real availability from local barbershops — grab a slot, walk in, and pay at the shop.":
    "ඔබේ ඊළඟ කොණ්ඩා කැපීම එක් ස්පර්ශයකින්. ඔබ අසල බාබර් සාප්පුවල සැබෑ ලබා ගැනීමේ හැකියාව — වේලාවක් ගන්න, පැමිණෙන්න, සාප්පුවේදී ගෙවන්න.",
  Customers: "පාරිභෝගිකයින්",
  "For barbershops": "බාබර් සාප්පු සඳහා",
  "Keep your barber close": "ඔබේ කොණ්ඩා කපන්නා ළඟ තබාගන්න",
  "Tap the heart on any shop and it stays in your favourites — no more searching for the same place every time.":
    "ඕනෑම සාප්පුවක හදවත තට්ටු කරන්න, එය ඔබේ ප්‍රියතමවල රැඳේ — සෑම විටම එකම තැන සොයන්නට අවශ්‍ය නැත.",
  "Find a shop": "සාප්පුවක් සොයන්න",
  "Made for Sri Lankan barbershops": "ශ්‍රී ලංකා බාබර් සාප්පු සඳහා නිර්මිතයි",
  "No apps, no online payment — just good cuts.":
    "යෙදුම් නැත, අන්තර්ජාල ගෙවීම් නැත — හොඳ කැපීම් පමණයි.",
  "This shop is not taking online bookings right now. You can still call them directly.":
    "මෙම සාප්පුව දැන් අන්තර්ජාල වෙන් කිරීම් ලබා නොගනී. ඔබට තවමත් කෙලින්ම අමතන්න පුළුවන්.",
  "Book online": "අන්තර්ජාලයෙන් වෙන් කරන්න",
  Call: "අමතන්න",
  "Today · {hours}": "අද · {hours}",
  "Book up to {days} days ahead": "දින {days}ක් ඉදිරියට වෙන් කරන්න",
  "Pay at the shop · {currency}": "සාප්පුවේදී ගෙවන්න · {currency}",
  "Opening hours": "විවෘත වේලාවන්",
  Monday: "සඳුදා",
  Tuesday: "අඟහරුවාදා",
  Wednesday: "බදාදා",
  Thursday: "බ්‍රහස්පතින්දා",
  Friday: "සිකුරාදා",
  Saturday: "සෙනසුරාදා",
  Sunday: "ඉරිදා",
  Closed: "වසා ඇත",
  "Closed today": "අද වසා ඇත",
  "Not listed": "සඳහන් කර නැත",
  "Hours not listed": "වේලාවන් සඳහන් කර නැත",
  "Every day": "සෑම දිනකම",
  "Live queue": "සජීවී පෝලිම",
  "{shop} · updates every 20 seconds":
    "{shop} · තත්පර 20කට වරක් යාවත්කාලීන වේ",
  "We could not load the queue right now.":
    "දැන් පෝලිම පූරණය කළ නොහැකි විය.",
  "In the chair": "පුටුවේ",
  Waiting: "රැඳී සිටින",
  "Barbers on duty": "සේවයේ සිටින කොණ්ඩා කපන්නෝ",
  "Your barber": "ඔබේ කොණ්ඩා කපන්නා",
  "Show all barbers": "සියලුම කොණ්ඩා කපන්නන් පෙන්වන්න",
  Available: "නිදහස්",
  "{count} waiting": "රැඳී සිටින {count}",
  "Add another token": "තවත් ටෝකනයක් එකතු කරන්න",
  "Queue token": "පෝලිම් ටෝකනය",
  "Estimated wait": "ඇස්තමේන්තුගත රැඳීම",
  "Little to no wait": "රැඳීමක් නැති තරම්",
  "About {minutes} min": "මිනිත්තු {minutes} පමණ",
  "The shop is closed right now. You can still join the queue for today if walk-ins are on.":
    "සාප්පුව දැන් වසා ඇත. පැමිණෙන අමුත්තන් සඳහා සක්‍රීය නම් අද පෝලිමට තවමත් එකතු විය හැක.",
  "Join the queue": "පෝලිමට එකතු වන්න",
  "Check how busy the shop is before you head over.":
    "පිටත් වීමට පෙර සාප්පුව කොපමණ කාර්යබහුල දැයි බලන්න.",
  "Walk-ins are turned off for this shop. Book an appointment instead.":
    "මෙම සාප්පුව සඳහා පැමිණෙන අමුත්තන් ක්‍රියා විරහිතයි. ඒ වෙනුවට වෙන් කිරීමක් කරන්න.",
  "Are you at the shop now, or booking ahead?":
    "ඔබ දැන් සාප්පුවේ සිටිනවාද, නැතිනම් කල්තියා වෙන් කරනවාද?",
  "Walk in — join the queue": "පැමිණ පෝලිමට එකතු වන්න",
  "Join today's live queue in arrival order and get a W-### ticket.":
    "පැමිණෙන පිළිවෙලට අද සජීවී පෝලිමට එකතු වී W-### ටිකට් එකක් ගන්න.",
  "Book an appointment": "වෙන් කිරීමක් කරන්න",
  "Reserve a future time and get an A-### ticket.":
    "අනාගත වේලාවක් වෙන් කර A-### ටිකට් එකක් ගන්න.",
  "Takes about a minute.": "විනාඩියක් පමණ ගතවේ.",
  "1. Pick a service": "1. සේවාවක් තෝරන්න",
  "2. Choose a barber": "2. කොණ්ඩා කපන්නෙක් තෝරන්න",
  "(optional)": "(විකල්ප)",
  "Any barber": "ඕනෑම කොණ්ඩා කපන්නෙක්",
  "Choose a barber": "කොණ්ඩා කපන්නෙක් තෝරන්න",
  "Your place in the queue follows the barber you pick.":
    "ඔබ තෝරන කොණ්ඩා කපන්නා අනුව ඔබේ පෝලිම් ස්ථානය තීරණය වේ.",
  Other: "වෙනත්",
  "Not listed? Join the walk-in queue.":
    "ලැයිස්තුවේ නැද්ද? වෝක්-ඉන් පෝලිමට එකතු වන්න.",
  "Choose a time": "වේලාවක් තෝරන්න",
  "Pick a day": "දවසක් තෝරන්න",
  "Next 14 days · {service}": "ඉදිරි දින 14 · {service}",
  "Change service": "සේවාව වෙනස් කරන්න",
  "Pick a time": "වේලාවක් තෝරන්න",
  "Could not load times.": "වේලාවන් පූරණය කළ නොහැකි විය.",
  "No times left on this day": "මෙදිනට වේලාවන් ඉතිරි නැත",
  "Closed or fully booked": "වසා ඇත හෝ සම්පූර්ණයෙන් වෙන් කර ඇත",
  "Try the next highlighted date in the strip above.":
    "ඉහත තීරුවේ ඊළඟ ඉස්මතු කළ දිනය උත්සාහ කරන්න.",
  "There are no open days in the next two weeks. Call the shop if you need a special arrangement.":
    "ඉදිරි සති දෙක තුළ විවෘත දින නොමැත. විශේෂ සැලැස්මක් අවශ්‍ය නම් සාප්පුවට කතා කරන්න.",
  "Your details": "ඔබේ විස්තර",
  "Change time": "වේලාව වෙනස් කරන්න",
  "Your name": "ඔබේ නම",
  "Phone number": "දුරකථන අංකය",
  "Sri Lankan mobile": "ශ්‍රී ලංකා ජංගම දුරකථනය",
  "Note for the barber": "කොණ්ඩා කපන්නාට සටහන",
  Optional: "විකල්ප",
  "Anything we should know?": "අප දැනගත යුතු යමක් තිබේද?",
  "Appointment fee": "වෙන් කිරීමේ ගාස්තුව",
  Free: "නොමිලේ",
  "I agree to the shop's booking and cancellation rules.":
    "සාප්පුවේ වෙන් කිරීම් සහ අවලංගු කිරීම් නීතිවලට මම එකඟ වෙමි.",
  "I can cancel online up to {cutoff} before my appointment.":
    "මගේ හමුවීමට පෙර {cutoff} දක්වා මට අන්තර්ජාලයෙන් අවලංගු කළ හැක.",
  "Online cancellation is not available; call the shop instead.":
    "අන්තර්ජාලයෙන් අවලංගු කිරීම නොමැත; ඒ වෙනුවට සාප්පුවට කතා කරන්න.",
  "Confirm booking": "වෙන් කිරීම තහවුරු කරන්න",
  Confirming: "තහවුරු කරමින්",
  "Choose a service": "සේවාවක් තෝරන්න",
  "{count} services": "සේවා {count}",
  "Book appointment": "වෙන් කිරීම කරන්න",
  "We could not load this shop.": "මෙම සාප්පුව පූරණය කළ නොහැකි විය.",
  "Go to the bookbarber.lk home page": "bookbarber.lk මුල් පිටුවට යන්න",
  "Booking reference": "වෙන් කිරීමේ යොමු අංකය",
  "We could not load this booking.": "මෙම වෙන් කිරීම පූරණය කළ නොහැකි විය.",
  "Booking links expire 30 days after the appointment. If you need help,":
    "වෙන් කිරීම් සබැඳි හමුවීමෙන් දින 30කට පසු කල් ඉකුත් වේ. උදව් අවශ්‍ය නම්,",
  "find your booking by reference": "යොමු අංකයෙන් ඔබේ වෙන් කිරීම සොයන්න",
  "starting in less than an hour": "පැයකටත් අඩු කාලයකින් ආරම්භ වේ",
  "starting in about an hour": "පැයක පමණින් ආරම්භ වේ",
  "starting in about {hours} hours": "පැය {hours}ක පමණින් ආරම්භ වේ",
  "Your appointment is {when}": "ඔබේ හමුවීම {when}",
  "{service} with {barber} at {time}, {date}.":
    "{date} දින {time} ට {barber} සමඟ {service}.",
  "Add it to your calendar so the reminder reaches you.":
    "මතක් කිරීමක් ලැබෙන පරිදි එය ඔබේ දින දර්ශනයට එකතු කරන්න.",
  "Request sent": "ඉල්ලීම යවා ඇත",
  "You are booked": "ඔබ වෙන් කර ඇත",
  "Save this page — it is your booking link. The shop also has your phone number.":
    "මෙම පිටුව සුරකින්න — එය ඔබේ වෙන් කිරීම් සබැඳියයි. සාප්පුවට ඔබේ දුරකථන අංකයද ඇත.",
  "Waiting for the shop to confirm": "සාප්පුව තහවුරු කිරීම බලාපොරොත්තුවෙන්",
  "This shop reviews requests. You will get a call or message if the time changes.":
    "මෙම සාප්පුව ඉල්ලීම් සමාලෝචනය කරයි. වේලාව වෙනස් වුවහොත් ඔබට ඇමතුමක් හෝ පණිවිඩයක් ලැබේ.",
  "Add to calendar": "දින දර්ශනයට එකතු කරන්න",
  Share: "බෙදාගන්න",
  "Calendar reminder": "දින දර්ශන මතක් කිරීම",
  "Calendar reminder time": "දින දර්ශන මතක් කිරීමේ වේලාව",
  "No reminder": "මතක් කිරීමක් නැත",
  "15 minutes before": "මිනිත්තු 15කට පෙර",
  "30 minutes before": "මිනිත්තු 30කට පෙර",
  "1 hour before": "පැය 1කට පෙර",
  "2 hours before": "පැය 2කට පෙර",
  "Book this again": "මෙය නැවත වෙන් කරන්න",
  "Opens a new booking at {shop} with {service} prefilled. You can change the service, barber, day or time before confirming.":
    "{shop} හි {service} සමඟ නව වෙන් කිරීමක් විවෘත කරයි. තහවුරු කිරීමට පෙර සේවාව, කොණ්ඩා කපන්නා, දිනය හෝ වේලාව වෙනස් කළ හැක.",
  "Book again": "නැවත වෙන් කරන්න",
  "Need a different time?": "වෙනත් වේලාවක් අවශ්‍යද?",
  "Rescheduling closes {cutoff} before the appointment.":
    "හමුවීමට පෙර {cutoff} දක්වා නැවත වෙන් කිරීම සිදු කළ හැක.",
  Reschedule: "නැවත වෙන් කරන්න",
  "Need to change something? Call the shop and they will sort it out.":
    "යමක් වෙනස් කිරීමට අවශ්‍යද? සාප්පුවට කතා කරන්න, ඔවුන් එය විසඳනු ඇත.",
  "Save this page. This link is the only way to manage the booking online and expires 30 days after your appointment.":
    "මෙම පිටුව සුරකින්න. අන්තර්ජාලයෙන් වෙන් කිරීම කළමනාකරණය කිරීමට ඇති එකම මාර්ගය මෙම සබැඳියයි. එය හමුවීමෙන් දින 30කට පසු කල් ඉකුත් වේ.",
  "New time confirmed.": "නව වේලාව තහවුරු කර ඇත.",
  "Your booking reference has not changed.":
    "ඔබේ වෙන් කිරීමේ යොමු අංකය වෙනස් වී නැත.",
  "Could not change the time": "වේලාව වෙනස් කළ නොහැකි විය",
  "Please try another slot.": "වෙනත් වේලාවක් උත්සාහ කරන්න.",
  "Pick a new time first.": "පළමුව නව වේලාවක් තෝරන්න.",
  "Visit shop": "සාප්පුව බලන්න",
  "Call shop": "සාප්පුවට කතා කරන්න",
  Service: "සේවාව",
  Barber: "කොණ්ඩා කපන්නා",
  Duration: "කාලය",
  Name: "නම",
  Phone: "දුරකථනය",
  "Your note": "ඔබේ සටහන",
  "the shop": "සාප්පුව",
  "Service price": "සේවා මිල",
  "This booking is {status}{reason}. You are welcome to book a new time.":
    "මෙම වෙන් කිරීම {status}{reason}. ඔබට නව වේලාවක් වෙන් කිරීමට සාදරයෙන් ආරාධනා කරමු.",
  "Pick a new time": "නව වේලාවක් තෝරන්න",
  "Currently {date} at {time}": "දැනට {date} දින {time} ට",
  "Confirm new time": "නව වේලාව තහවුරු කරන්න",
  "No open times on this day. Try another date above.":
    "මෙදින විවෘත වේලාවන් නොමැත. ඉහත වෙනත් දිනයක් උත්සාහ කරන්න.",
  "View shop": "සාප්පුව බලන්න",
  "Walk-in queue": "පැමිණෙන අමුත්තන්ගේ පෝලිම",
  "Join today's queue from your phone.":
    "ඔබේ දුරකථනයෙන් අද පෝලිමට එකතු වන්න.",
  "In chair": "පුටුවේ",
  "Est. wait": "ඇ. රැඳීම",
  "Walk-ins are closed right now": "පැමිණෙන අමුත්තන් දැන් වසා ඇත",
  "This shop is paused and is not taking queue tickets.":
    "මෙම සාප්පුව තාවකාලිකව නවතා ඇති අතර පෝලිම් ටිකට් ලබා නොගනී.",
  "The shop has turned off walk-ins for now. You can still book an appointment ahead.":
    "සාප්පුව දැන් පැමිණෙන අමුත්තන් ක්‍රියා විරහිත කර ඇත. ඔබට තවමත් කල්තියා වෙන් කිරීමක් කළ හැක.",
  "Join today's queue": "අද පෝලිමට එකතු වන්න",
  "We'll give you a ticket number. The shop serves walk-ins in arrival order, so keep this page open to follow your place.":
    "අපි ඔබට ටිකට් අංකයක් දෙමු. සාප්පුව පැමිණෙන පිළිවෙලට අමුත්තන් සේවය කරයි, එබැවින් ඔබේ ස්ථානය දැනගැනීමට මෙම පිටුව විවෘතව තබන්න.",
  "Name for the barber": "කොණ්ඩා කපන්නාට නම",
  "So the shop can reach you": "සාප්පුවට ඔබව සම්බන්ධ කරගැනීමට",
  "Could not join the queue. Please try again.":
    "පෝලිමට එකතු විය නොහැකි විය. නැවත උත්සාහ කරන්න.",
  "Get my queue ticket": "මගේ පෝලිම් ටිකට් ගන්න",
  "We could not refresh your ticket. Check your connection and try again.":
    "ඔබේ ටිකට් යාවත්කාලීන කළ නොහැකි විය. ඔබේ සම්බන්ධතාවය පරීක්ෂා කර නැවත උත්සාහ කරන්න.",
  "You're in the chair": "ඔබ දැන් පුටුවේ",
  "All done — thanks for visiting": "සියල්ල අවසන් — පැමිණීමට ස්තුතියි",
  "This ticket is no longer active": "මෙම ටිකට් තවදුරටත් සක්‍රීය නැත",
  "You're next in line": "ඊළඟට ඔබයි",
  "{count} ahead of you": "ඔබට පෙර {count} දෙනෙක්",
  "Your queue ticket": "ඔබේ පෝලිම් ටිකට්",
  arrived: "පැමිණ ඇත",
  "in progress": "ක්‍රියාත්මකයි",
  completed: "අවසන්",
  cancelled: "අවලංගුයි",
  "no show": "නොපැමිණියා",
  "under 5 minutes": "මිනිත්තු 5ට අඩු",
  "about {minutes} minutes": "මිනිත්තු {minutes} පමණ",
  "The shop will call your name.": "සාප්පුව ඔබේ නම කියනු ඇත.",
  "Next available": "ඊළඟට ලබා ගත හැකි",
  Joined: "එකතු වූ වේලාව",
  "Updated {time} · refreshes every 20s":
    "යාවත්කාලීන {time} · තත්පර 20කට වරක් යාවත්කාලීන වේ",
  "Book another visit": "තවත් අවස්ථාවක් වෙන් කරන්න",
  "Find your booking": "ඔබේ වෙන් කිරීම සොයන්න",
  "Enter the shop link and the details you booked with. We will open your booking page where you can cancel or pick a new time.":
    "සාප්පු සබැඳිය සහ ඔබ වෙන් කළ විස්තර ඇතුළත් කරන්න. අවලංගු කිරීමට හෝ නව වේලාවක් තෝරාගැනීමට ඔබේ වෙන් කිරීම් පිටුව අපි විවෘත කරමු.",
  "Shop link": "සාප්පු සබැඳිය",
  "The part after /shop/": "/shop/ ට පසු කොටස",
  "Looks like BK-ABC123": "BK-ABC123 වගේ",
  "Used for the booking": "වෙන් කිරීමට භාවිත කළ දුරකථනය",
  "Your booking link is the easiest way back. If you saved it, open it directly. Booking links expire 30 days after the appointment.":
    "ඔබේ වෙන් කිරීම් සබැඳිය නැවත පැමිණීමට පහසුම මාර්ගයයි. සුරකින්නේ නම්, එය කෙලින්ම විවෘත කරන්න. වෙන් කිරීම් සබැඳි හමුවීමෙන් දින 30කට පසු කල් ඉකුත් වේ.",
  "We only show a booking when the reference and phone number match. The shop never sees this search.":
    "යොමු අංකය සහ දුරකථන අංකය ගැලපෙන විට පමණක් අපි වෙන් කිරීමක් පෙන්වමු. සාප්පුව මෙම සෙවුම කිසිදා නොදකී.",
  "We could not find that booking. Check the details and try again.":
    "එම වෙන් කිරීම සොයාගත නොහැකි විය. විස්තර පරීක්ෂා කර නැවත උත්සාහ කරන්න.",
  "Enter the shop link.": "සාප්පු සබැඳිය ඇතුළත් කරන්න.",
  "Enter your booking reference.":
    "ඔබේ වෙන් කිරීමේ යොමු අංකය ඇතුළත් කරන්න.",
  "Enter the phone number used for the booking.":
    "වෙන් කිරීමට භාවිත කළ දුරකථන අංකය ඇතුළත් කරන්න.",
  "Built for barbershops": "බාබර් සාප්පු සඳහා නිර්මිතයි",
  "Your chairs, booked.": "ඔබේ පුටු, වෙන් කර ඇත.",
  "Your day, calm.": "ඔබේ දවස, සන්සුන්.",
  "bookbarber.lk gives Sri Lankan barbershops a booking page customers actually use, and a dashboard that keeps the day moving.":
    "bookbarber.lk ශ්‍රී ලංකා බාබර් සාප්පුවලට පාරිභෝගිකයන් සැබවින්ම භාවිත කරන වෙන් කිරීම් පිටුවක් සහ දවස ගමන් කරවන උපකරණ පුවරුවක් ලබා දෙයි.",
  "Live availability that never double-books a barber":
    "කොණ්ඩා කපන්නෙකු දෙවරක් වෙන් නොකරන සජීවී ලබා ගැනීමේ හැකියාව",
  "Walk-ins, approvals and today's queue in one screen":
    "පැමිණෙන අමුත්තන්, අනුමැතීන් සහ අද පෝලිම එක් තිරයක",
  "Share your booking link on WhatsApp and Instagram":
    "ඔබේ වෙන් කිරීම් සබැඳිය WhatsApp සහ Instagram හි බෙදාගන්න",
  "Built for Sri Lankan phone numbers and LKR pricing":
    "ශ්‍රී ලංකා දුරකථන අංක සහ LKR මිල සඳහා නිර්මිතයි",
  "Manage today's queue, your services and your booking link.":
    "අද පෝලිම, ඔබේ සේවා සහ වෙන් කිරීම් සබැඳිය කළමනාකරණය කරන්න.",
  "New to bookbarber.lk?": "bookbarber.lk අලුත්ද?",
  "Create an account": "ගිණුමක් සාදන්න",
  Email: "ඊමේල්",
  Password: "මුරපදය",
  "Forgot?": "අමතකද?",
  "Welcome back.": "නැවත සාදරයෙන් පිළිගනිමු.",
  "Welcome back, {name}": "නැවත සාදරයෙන් පිළිගනිමු, {name}",
  "Barber at {shop}": "{shop} හි කොණ්ඩා කපන්නා",
  "Could not sign in.": "පිවිසිය නොහැකි විය.",
  Platform: "වේදිකාව",
  Overview: "සමාලෝචනය",
  Shops: "සාප්පු",
  Appointments: "වෙන් කිරීම්",
  "Create shop": "සාප්පුවක් සාදන්න",
  Dashboard: "උපකරණ පුවරුව",
  Upcoming: "ඉදිරි",
  Add: "එකතු කරන්න",
  Services: "සේවා",
  More: "තව",
  Stats: "සංඛ්‍යාලේඛන",
  "Share & QR": "බෙදාගැනීම සහ QR",
  Settings: "සැකසීම්",
  Owner: "හිමිකරු",
  "Shop tools": "සාප්පු මෙවලම්",
  "View public page": "පොදු පිටුව බලන්න",
  Active: "සක්‍රීය",
  Paused: "තාවකාලිකව නවතා ඇත",
  "Switch shop": "සාප්පුව මාරු කරන්න",
  Pending: "බලාපොරොත්තුවෙන්",
  Confirmed: "තහවුරු කර ඇත",
  Arrived: "පැමිණ ඇත",
  Completed: "අවසන්",
  Cancelled: "අවලංගු කර ඇත",
  Rejected: "ප්‍රතික්ෂේප කර ඇත",
  "No-show": "නොපැමිණි",
  Confirm: "තහවුරු කරන්න",
  Reject: "ප්‍රතික්ෂේප කරන්න",
  Start: "අරඹන්න",
  Complete: "අවසන් කරන්න",
  "Create your account": "ඔබේ ගිණුම සාදන්න",
  "Set up your barbershop in a few minutes. No card required.":
    "විනාඩි කිහිපයකින් ඔබේ බාබර් සාප්පුව සකසන්න. කාඩ්පතක් අවශ්‍ය නැත.",
  "Already have an account?": "දැනටමත් ගිණුමක් තිබේද?",
  "Full name": "සම්පූර්ණ නම",
  "At least 8 characters": "අවම අකුරු 8ක්",
  "Confirm password": "මුරපදය තහවුරු කරන්න",
  "Create account": "ගිණුම සාදන්න",
  "Check your inbox": "ඔබේ එන ලිපි බලන්න",
  "Confirm your email address to finish creating your account.":
    "ඔබේ ගිණුම සෑදීම අවසන් කිරීමට ඔබේ ඊමේල් ලිපිනය තහවුරු කරන්න.",
  "We sent a confirmation link to {email}. Open it, then sign in.":
    "{email} වෙත තහවුරු කිරීමේ සබැඳියක් අපි යැව්වෙමු. එය විවෘත කර පසුව පිවිසෙන්න.",
  "Go to sign in": "පිවිසීමට යන්න",
  "Enter your full name.": "ඔබේ සම්පූර්ණ නම ඇතුළත් කරන්න.",
  "Use at least 8 characters.": "අවම අකුරු 8ක් භාවිත කරන්න.",
  "Passwords do not match.": "මුරපද නොගැලපේ.",
  "Enter your email address.": "ඔබේ ඊමේල් ලිපිනය ඇතුළත් කරන්න.",
  "Enter your password.": "ඔබේ මුරපදය ඇතුළත් කරන්න.",
  "Could not sign up.": "ලියාපදිංචි විය නොහැකි විය.",
  " (pending)": " (බලාපොරොත්තුවෙන්)",
  "pay at shop": "සාප්පුවේදී ගෙවන්න",
  "Cancel with a reason": "හේතුවක් සමඟ අවලංගු කරන්න",
  "Reason (optional). The customer may see this.":
    "හේතුව (විකල්ප). පාරිභෝගිකයාට මෙය පෙනිය හැක.",
  "Install bookbarber.lk": "bookbarber.lk ස්ථාපනය කරන්න",
  "One tap from your home screen. Book faster next time.":
    "මුල් තිරයෙන් එක් ස්පර්ශයක්. ඊළඟ වතාවේ වේගයෙන් වෙන් කරන්න.",
  Install: "ස්ථාපනය කරන්න",
  "Not now": "දැන් නොවේ",
  Tap: "තට්ටු කරන්න",
  "Share, then": "බෙදාගන්න, ඉන්පසු",
  "Add to Home Screen": "මුල් තිරයට එකතු කරන්න",
  "Got it": "තේරුණා",
  "Dismiss install prompt": "ස්ථාපන ඉල්ලීම වසන්න",
  "Waiting for approval": "අනුමැතිය බලාපොරොත්තුවෙන්",
  "Your email is confirmed and your shop request has been received. A platform administrator has to approve the shop before your dashboard and public booking page go live.":
    "ඔබේ ඊමේල් තහවුරු වී ඇති අතර ඔබේ සාප්පු ඉල්ලීම ලැබී ඇත. ඔබේ උපකරණ පුවරුව සහ පොදු වෙන් කිරීම් පිටුව සක්‍රීය වීමට පෙර වේදිකා පරිපාලකයෙකු සාප්පුව අනුමත කළ යුතුය.",
  "Check again": "නැවත පරීක්ෂා කරන්න",
  "Set up your shop.": "ඔබේ සාප්පුව සකසන්න.",
  "Take bookings today.": "අදම වෙන් කිරීම් ලබා ගන්න.",
  "One account can run more than one shop. You can invite barbers and fine-tune every rule once you are in.":
    "එක් ගිණුමකින් සාප්පු එකකට වඩා කළමනාකරණය කළ හැක. ඔබ ඇතුළු වූ පසු කොණ්ඩා කපන්නන්ට ආරාධනා කර සෑම නීතියක්ම සකස් කළ හැක.",
  "A public booking page at /shop/your-shop":
    "/shop/your-shop හි පොදු වෙන් කිරීම් පිටුවක්",
  "Live availability that cannot double-book a barber":
    "කොණ්ඩා කපන්නෙකු දෙවරක් වෙන් කළ නොහැකි සජීවී ලබා ගැනීමේ හැකියාව",
  "Walk-ins, approvals and today's queue on one screen":
    "පැමිණෙන අමුත්තන්, අනුමැතීන් සහ අද පෝලිම එක් තිරයක",
  "Share your link on WhatsApp and Instagram":
    "ඔබේ සබැඳිය WhatsApp සහ Instagram හි බෙදාගන්න",
  "Create your shop": "ඔබේ සාප්පුව සාදන්න",
  "Start with the name and public link. You can change them later.":
    "නම සහ පොදු සබැඳිය සමඟ ආරම්භ කරන්න. පසුව ඒවා වෙනස් කළ හැක.",
  "Self-service shop creation is currently closed. Ask the bookbarber.lk team to set up your shop, then refresh this page.":
    "ස්වයං සේවා සාප්පු නිර්මාණය දැනට වසා ඇත. ඔබේ සාප්පුව සැකසීමට bookbarber.lk කණ්ඩායමෙන් ඉල්ලා මෙම පිටුව යාවත්කාලීන කරන්න.",
  "Enter your shop name.": "ඔබේ සාප්පුවේ නම ඇතුළත් කරන්න.",
  "Use a link of 3–40 lowercase letters, numbers or hyphens.":
    "කුඩා අකුරු, අංක හෝ ඉරි යොදා 3–40ක සබැඳියක් භාවිත කරන්න.",
  "Shop name": "සාප්පුවේ නම",
  "Public link": "පොදු සබැඳිය",
  "Your shop stays hidden from customers until a platform administrator approves it. You can set up services and hours in the meantime.":
    "වේදිකා පරිපාලකයෙකු අනුමත කරන තෙක් ඔබේ සාප්පුව පාරිභෝගිකයන්ගෙන් සැඟවී ඇත. ඒ අතරතුර සේවා සහ වේලාවන් සකසා ගත හැක.",
  "Shop request sent.": "සාප්පු ඉල්ලීම යවා ඇත.",
  "A platform administrator will review and approve your shop.":
    "වේදිකා පරිපාලකයෙකු ඔබේ සාප්පුව සමාලෝචනය කර අනුමත කරනු ඇත.",
  "Could not create the shop. Please try again.":
    "සාප්පුව සෑදිය නොහැකි විය. නැවත උත්සාහ කරන්න.",
  Accounts: "ගිණුම්",
  "Every completed job and what you collected.":
    "අවසන් කළ සෑම වැඩක් සහ ඔබ එකතු කළ මුදල.",
  "Record payment": "ගෙවීම වාර්තා කරන්න",
  quoted: "සඳහන් මිල",
  "Amount charged ({currency})": "අය කළ මුදල ({currency})",
  "Tip (optional)": "ටිප් (අවශ්‍ය නැත)",
  "Payment method": "ගෙවීම් ක්‍රමය",
  Cash: "මුදල්",
  Card: "කාඩ්පත",
  Transfer: "මාරු කිරීම",
  "Total collected": "එකතු වූ මුළු මුදල",
  "Mark completed": "අවසන් කළ ලෙස සලකන්න",
  Collected: "එකතු කළ",
  tip: "ටිප්",
  jobs: "වැඩ",
  Jobs: "වැඩ",
  Tips: "ටිප්",
  Gratuities: "සේවක තෑගි",
  "Total in": "මුළු ආදායම",
  "Average ticket": "සාමාන්‍ය ගෙවීම",
  "per job": "එක් වැඩකට",
  "Export CSV": "CSV අපනයනය",
  Report: "වාර්තාව",
  "Hide report": "වාර්තාව සඟවන්න",
  "Income report": "ආදායම් වාර්තාව",
  "By barber": "කොණ්ඩා කපන්නා අනුව",
  "By service": "සේවාව අනුව",
  "By payment method": "ගෙවීම් ක්‍රමය අනුව",
  "All barbers": "සියලු කොණ්ඩා කපන්නන්",
  From: "සිට",
  To: "දක්වා",
  "7 days": "දින 7",
  "This month": "මෙම මාසය",
  "Last month": "පසුගිය මාසය",
  "No completed jobs in this range": "මෙම කාල පරාසයේ අවසන් කළ වැඩ නැත",
  "Finish a booking and enter the amount collected; it will appear here.":
    "වෙන් කිරීමක් අවසන් කර එකතු කළ මුදල ඇතුළත් කරන්න; එය මෙහි දිස්වේ.",
  "Could not load the accounts.": "ගිණුම් පූරණය කළ නොහැකි විය.",
  "Accounts are available to the shop owner.": "ගිණුම් සාප්පු හිමිකරුට පමණි.",
  "Not recorded": "සටහන් කර නැත",
  "Generated {when} by bookbarber.lk":
    "bookbarber.lk විසින් {when} ජනනය කරන ලදී",
  "All amounts in {currency}": "සියලු මුදල් {currency} වලින්",
  Customer: "පාරිභෝගිකයා",
  Reference: "යොමු අංකය",
  Charge: "අය කිරීම",
  Total: "මුළු",
  Method: "ක්‍රමය",
  Print: "මුද්‍රණය",
};

const ta: Dict = {
  Language: "மொழி",
  "Change language": "மொழியை மாற்று",
  "Try again": "மீண்டும் முயற்சி",
  Retry: "மீண்டும் முயற்சி",
  Refresh: "புதுப்பி",
  Back: "பின்செல்",
  Close: "மூடு",
  Cancel: "ரத்து செய்",
  Today: "இன்று",
  Tomorrow: "நாளை",
  Morning: "காலை",
  Afternoon: "மதியம்",
  Evening: "மாலை",
  "Find my booking": "எனது முன்பதிவைக் கண்டறி",
  "Find a booking": "முன்பதிவைக் கண்டறி",
  "Sign in": "உள்நுழை",
  "Sign out": "வெளியேறு",
  Home: "முகப்பு",
  "Go back": "பின்செல்லவும்",
  "Back to home": "முகப்புக்குத் திரும்பு",
  "Book a barbershop near you":
    "உங்களுக்கு அருகிலுள்ள முடிதிருத்தும் கடையை முன்பதிவு செய்யுங்கள்",
  "Find your barber.": "உங்கள் முடிதிருத்துபவரைக் கண்டறியுங்கள்.",
  "Grab your slot.": "உங்கள் நேரத்தைப் பிடியுங்கள்.",
  "See real availability from local shops, pick your service and time, then pay at the shop. Booking takes less than a minute.":
    "உள்ளூர் கடைகளின் உண்மையான நேரங்களைப் பாருங்கள், சேவை மற்றும் நேரத்தைத் தேர்ந்தெடுங்கள், பிறகு கடையில் பணம் செலுத்துங்கள். முன்பதிவுக்கு ஒரு நிமிடத்திற்கும் குறைவே.",
  "Search a shop or city": "கடை அல்லது நகரத்தைத் தேடுங்கள்",
  "Your favourites: {names}": "உங்கள் பிடித்தவை: {names}",
  "Search shops by name or city": "பெயர் அல்லது நகரத்தின்படி கடைகளைத் தேடுங்கள்",
  "Find shops": "கடைகளைக் கண்டறியுங்கள்",
  "Live availability": "நேரலை இருப்பு",
  "Pay at the shop": "கடையில் பணம் செலுத்துங்கள்",
  "No app needed": "ஆப் தேவையில்லை",
  "Your favourites": "உங்கள் பிடித்தவை",
  "+{count} more": "+{count} மேலும்",
  "Open today": "இன்று திறந்திருக்கிறது",
  "Today · available": "இன்று · கிடைக்கும்",
  "{count} slots": "{count} நேரங்கள்",
  Book: "முன்பதிவு",
  "Instant confirmation": "உடனடி உறுதிப்படுத்தல்",
  "Free to book": "இலவச முன்பதிவு",
  "Try the demo shop": "டெமோ கடையை முயற்சிக்கவும்",
  Barbershops: "முடிதிருத்தும் கடைகள்",
  "Shops matching “{query}”": "“{query}” உடன் பொருந்தும் கடைகள்",
  "Book with a local shop": "உள்ளூர் கடையில் முன்பதிவு செய்யுங்கள்",
  "Swipe to browse · tap a shop to book":
    "ஸ்வைப் செய்து பாருங்கள் · முன்பதிவுக்கு கடையைத் தட்டுங்கள்",
  "{count} shops taking bookings": "முன்பதிவுகளை ஏற்கும் {count} கடைகள்",
  "{count} shop taking bookings": "முன்பதிவுகளை ஏற்கும் {count} கடை",
  "Saved on this device": "இந்த சாதனத்தில் சேமிக்கப்பட்டது",
  "Remove {name} from favourites": "{name} பிடித்தவையிலிருந்து நீக்கு",
  "We could not load shops right now.": "இப்போது கடைகளை ஏற்ற முடியவில்லை.",
  "No shops matched your search. Try another name or city.":
    "தேடலுக்கு கடைகள் பொருந்தவில்லை. வேறு பெயர் அல்லது நகரத்தை முயற்சிக்கவும்.",
  "No shops are listed yet. Check back soon.":
    "இன்னும் கடைகள் பட்டியலிடப்படவில்லை. சிறிது நேரத்தில் மீண்டும் பாருங்கள்.",
  "Location not listed": "இருப்பிடம் பட்டியலிடப்படவில்லை",
  "Book now": "இப்போது முன்பதிவு",
  "Pick a shop": "கடையைத் தேர்ந்தெடுங்கள்",
  "Browse barbershops near you.":
    "அருகிலுள்ள முடிதிருத்தும் கடைகளைப் பாருங்கள்.",
  "Choose service & time": "சேவை மற்றும் நேரத்தைத் தேர்ந்தெடுங்கள்",
  "See live slots and pick a barber.":
    "நேரலை நேரங்களைப் பார்த்து முடிதிருத்துபவரைத் தேர்ந்தெடுங்கள்.",
  "No app and no online payment.":
    "ஆப் இல்லை, ஆன்லைன் பணம் செலுத்துதல் இல்லை.",
  "Browse shops": "கடைகளைப் பார்",
  "How booking works": "முன்பதிவு எப்படி வேலை செய்கிறது",
  "List your shop": "உங்கள் கடையைப் பட்டியலிடுங்கள்",
  "Shop sign in": "கடை உள்நுழைவு",
  "Put your barbershop online — without the paperwork.":
    "உங்கள் முடிதிருத்தும் கடையை ஆன்லைனில் கொண்டு வாருங்கள் — காகித வேலைகள் இல்லாமல்.",
  "bookbarber.lk is a booking app made for Sri Lankan barbershops. Your customers book from any phone, your chair stays full, and you run the day from one simple dashboard.":
    "bookbarber.lk இலங்கை முடிதிருத்தும் கடைகளுக்காக உருவாக்கப்பட்ட முன்பதிவு ஆப். உங்கள் வாடிக்கையாளர்கள் எந்த ஃபோனிலிருந்தும் முன்பதிவு செய்வார்கள், உங்கள் நாற்காலி நிரம்பியிருக்கும், ஒரு எளிய டாஷ்போர்டில் உங்கள் நாளை நடத்துங்கள்.",
  "Register your shop": "உங்கள் கடையைப் பதிவு செய்யுங்கள்",
  "Chat on WhatsApp": "WhatsApp-இல் பேசுங்கள்",
  "Prefer to talk first? Call us — we can set it up with you.":
    "முதலில் பேச விரும்புகிறீர்களா? எங்களை அழையுங்கள் — நாங்கள் உங்களுடன் அமைத்துத் தருகிறோம்.",
  "What you get": "உங்களுக்குக் கிடைப்பவை",
  "Online bookings, 24/7": "ஆன்லைன் முன்பதிவுகள், 24/7",
  "Customers see your real free times and book in under a minute. No calls while you are cutting.":
    "வாடிக்கையாளர்கள் உங்கள் உண்மையான காலி நேரங்களைப் பார்த்து ஒரு நிமிடத்தில் முன்பதிவு செய்வார்கள். நீங்கள் வெட்டும்போது ஃபோன் அழைப்புகள் இல்லை.",
  "Give walk-ins a live token and an honest wait time, so nobody crowds the door.":
    "நேரடியாக வருபவர்களுக்கு நேரடி டோக்கனும் உண்மையான காத்திருப்பு நேரமும் கொடுங்கள், கதவருகே யாரும் கூடுவதில்லை.",
  "Automatic reminders": "தானியங்கி நினைவூட்டல்கள்",
  "A day before and an hour before, customers get a reminder with your shop name and time.":
    "ஒரு நாள் முன்பும் ஒரு மணி நேரம் முன்பும், உங்கள் கடை பெயர் மற்றும் நேரத்துடன் வாடிக்கையாளர்களுக்கு நினைவூட்டல் வரும்.",
  "No card fees, no payout delays. Customers pay you directly, the way you already work.":
    "கார்டு கட்டணங்கள் இல்லை, பணம் தாமதமில்லை. வாடிக்கையாளர்கள் நேரடியாக உங்களுக்குப் பணம் செலுத்துவார்கள், நீங்கள் இப்போது வேலை செய்வது போலவே.",
  "One link for everything": "எல்லாவற்றுக்கும் ஒரு இணைப்பு",
  "Share your shop link on WhatsApp, Instagram or Google. It works without customers installing an app.":
    "உங்கள் கடை இணைப்பை WhatsApp, Instagram அல்லது Google-இல் பகிருங்கள். வாடிக்கையாளர்கள் ஆப் நிறுவாமல் வேலை செய்யும்.",
  "Your own dashboard": "உங்கள் சொந்த டாஷ்போர்டு",
  "See today's chair, upcoming bookings, your barbers, services and hours from your phone.":
    "இன்றைய நாற்காலி, வரவிருக்கும் முன்பதிவுகள், உங்கள் முடிதிருத்துபவர்கள், சேவைகள் மற்றும் நேரங்களை உங்கள் ஃபோனில் பாருங்கள்.",
  "How it works": "இது எப்படி வேலை செய்கிறது",
  "Create the shop, add your services, barbers and opening hours. It takes a few minutes.":
    "கடையை உருவாக்கி, உங்கள் சேவைகள், முடிதிருத்துபவர்கள் மற்றும் திறந்த நேரங்களைச் சேர்க்கவும். சில நிமிடங்கள் மட்டுமே.",
  "Share your booking link": "உங்கள் முன்பதிவு இணைப்பைப் பகிருங்கள்",
  "Put it on WhatsApp, social media or a QR code at the counter. Customers book from any phone.":
    "அதை WhatsApp, சமூக வலைத்தளம் அல்லது கவுண்டரில் உள்ள QR குறியீட்டில் வைக்கவும். வாடிக்கையாளர்கள் எந்த ஃபோனிலிருந்தும் முன்பதிவு செய்வார்கள்.",
  "Run your day": "உங்கள் நாளை நடத்துங்கள்",
  "Bookings, walk-ins and reminders land in one place. You keep serving; the app keeps the schedule.":
    "முன்பதிவுகள், நேரடி வருகைகள் மற்றும் நினைவூட்டல்கள் ஒரே இடத்தில். நீங்கள் சேவை செய்யுங்கள்; ஆப் அட்டவணையைப் பராமரிக்கும்.",
  "Register or ask anything": "பதிவு செய்யுங்கள் அல்லது எதையும் கேளுங்கள்",
  "WhatsApp or call": "WhatsApp அல்லது அழைப்பு",
  WhatsApp: "WhatsApp",
  "Another number": "மற்றொரு எண்",
  "Send email": "மின்னஞ்சல் அனுப்பு",
  "Already set up your shop?": "உங்கள் கடையை ஏற்கனவே அமைத்துவிட்டீர்களா?",
  "Open your dashboard from the sign-in page.":
    "உள்நுழைவுப் பக்கத்திலிருந்து உங்கள் டாஷ்போர்டைத் திறக்கவும்.",
  "Your next cut is one tap away. Real availability from local barbershops — grab a slot, walk in, and pay at the shop.":
    "உங்கள் அடுத்த வெட்டு ஒரு தட்டலில். உள்ளூர் முடிதிருத்தும் கடைகளின் உண்மையான நேரங்கள் — நேரத்தைப் பிடியுங்கள், நேரடியாக வாருங்கள், கடையில் பணம் செலுத்துங்கள்.",
  Customers: "வாடிக்கையாளர்கள்",
  "For barbershops": "முடிதிருத்தும் கடைகளுக்கு",
  "Keep your barber close": "உங்கள் முடிதிருத்துபவரை அருகில் வைத்திருங்கள்",
  "Tap the heart on any shop and it stays in your favourites — no more searching for the same place every time.":
    "எந்த கடையிலும் இதயத்தைத் தட்டுங்கள், அது உங்கள் பிடித்தவையில் இருக்கும் — ஒவ்வொரு முறையும் அதே இடத்தைத் தேட வேண்டியதில்லை.",
  "Find a shop": "கடையைக் கண்டறி",
  "Made for Sri Lankan barbershops":
    "இலங்கை முடிதிருத்தும் கடைகளுக்காக உருவாக்கப்பட்டது",
  "No apps, no online payment — just good cuts.":
    "ஆப்கள் இல்லை, ஆன்லைன் பணம் இல்லை — நல்ல வெட்டுக்கள் மட்டும்.",
  "This shop is not taking online bookings right now. You can still call them directly.":
    "இந்தக் கடை இப்போது ஆன்லைன் முன்பதிவுகளை ஏற்கவில்லை. நீங்கள் நேரடியாக அழைக்கலாம்.",
  "Book online": "ஆன்லைனில் முன்பதிவு",
  Call: "அழை",
  "Today · {hours}": "இன்று · {hours}",
  "Book up to {days} days ahead": "{days} நாட்கள் முன்பதிவு செய்யலாம்",
  "Pay at the shop · {currency}": "கடையில் பணம் செலுத்துங்கள் · {currency}",
  "Opening hours": "திறந்திருக்கும் நேரங்கள்",
  Monday: "திங்கள்",
  Tuesday: "செவ்வாய்",
  Wednesday: "புதன்",
  Thursday: "வியாழன்",
  Friday: "வெள்ளி",
  Saturday: "சனி",
  Sunday: "ஞாயிறு",
  Closed: "மூடப்பட்டுள்ளது",
  "Closed today": "இன்று மூடப்பட்டுள்ளது",
  "Not listed": "பட்டியலிடப்படவில்லை",
  "Hours not listed": "நேரங்கள் பட்டியலிடப்படவில்லை",
  "Every day": "ஒவ்வொரு நாளும்",
  "Live queue": "நேரலை வரிசை",
  "{shop} · updates every 20 seconds":
    "{shop} · 20 வினாடிகளுக்கு ஒருமுறை புதுப்பிக்கப்படும்",
  "We could not load the queue right now.": "இப்போது வரிசையை ஏற்ற முடியவில்லை.",
  "In the chair": "நாற்காலியில்",
  Waiting: "காத்திருப்பவர்கள்",
  "Barbers on duty": "சேவையில் உள்ள முடிதிருத்துபவர்கள்",
  "Your barber": "உங்கள் முடிதிருத்துபவர்",
  "Show all barbers": "அனைத்து முடிதிருத்துபவர்களையும் காட்டு",
  Available: "கிடைக்கிறார்",
  "{count} waiting": "{count} பேர் காத்திருக்கின்றனர்",
  "Add another token": "மற்றொரு டோக்கனைச் சேர்க்கவும்",
  "Queue token": "வரிசை டோக்கன்",
  "Estimated wait": "மதிப்பிடப்பட்ட காத்திருப்பு",
  "Little to no wait": "காத்திருப்பு மிகக் குறைவு",
  "About {minutes} min": "சுமார் {minutes} நிமிடங்கள்",
  "The shop is closed right now. You can still join the queue for today if walk-ins are on.":
    "கடை இப்போது மூடப்பட்டுள்ளது. நேரடி வருகைகள் இயக்கத்தில் இருந்தால் இன்றைய வரிசையில் இன்னும் சேரலாம்.",
  "Join the queue": "வரிசையில் சேரவும்",
  "Check how busy the shop is before you head over.":
    "புறப்படும் முன் கடை எவ்வளவு பிஸியாக உள்ளது என்று பாருங்கள்.",
  "Walk-ins are turned off for this shop. Book an appointment instead.":
    "இந்தக் கடையில் நேரடி வருகைகள் நிறுத்தப்பட்டுள்ளன. அதற்குப் பதிலாக முன்பதிவு செய்யுங்கள்.",
  "Are you at the shop now, or booking ahead?":
    "நீங்கள் இப்போது கடையில் இருக்கிறீர்களா, அல்லது முன்கூட்டியே முன்பதிவு செய்கிறீர்களா?",
  "Walk in — join the queue": "நேரடியாக வந்து வரிசையில் சேரவும்",
  "Join today's live queue in arrival order and get a W-### ticket.":
    "வரும் வரிசைப்படி இன்றைய நேரலை வரிசையில் சேர்ந்து W-### டிக்கெட் பெறுங்கள்.",
  "Book an appointment": "முன்பதிவு செய்யுங்கள்",
  "Reserve a future time and get an A-### ticket.":
    "எதிர்கால நேரத்தை முன்பதிவு செய்து A-### டிக்கெட் பெறுங்கள்.",
  "Takes about a minute.": "ஒரு நிமிடம் மட்டுமே ஆகும்.",
  "1. Pick a service": "1. சேவையைத் தேர்ந்தெடுங்கள்",
  "2. Choose a barber": "2. முடிதிருத்துபவரைத் தேர்ந்தெடுங்கள்",
  "(optional)": "(விருப்பமானது)",
  "Any barber": "எந்த முடிதிருத்துபவரும்",
  "Choose a barber": "முடிதிருத்துபவரைத் தேர்ந்தெடுங்கள்",
  "Your place in the queue follows the barber you pick.":
    "நீங்கள் தேர்ந்தெடுக்கும் முடிதிருத்துபவருக்கு ஏற்ப உங்கள் வரிசை இடம் மாறும்.",
  Other: "மற்றவை",
  "Not listed? Join the walk-in queue.":
    "பட்டியலில் இல்லையா? வாக்-இன் வரிசையில் சேருங்கள்.",
  "Choose a time": "நேரத்தைத் தேர்ந்தெடுங்கள்",
  "Pick a day": "நாளைத் தேர்ந்தெடுங்கள்",
  "Next 14 days · {service}": "அடுத்த 14 நாட்கள் · {service}",
  "Change service": "சேவையை மாற்று",
  "Pick a time": "நேரத்தைத் தேர்ந்தெடுங்கள்",
  "Could not load times.": "நேரங்களை ஏற்ற முடியவில்லை.",
  "No times left on this day": "இந்த நாளில் நேரங்கள் இல்லை",
  "Closed or fully booked":
    "மூடப்பட்டுள்ளது அல்லது முழுமையாக முன்பதிவு செய்யப்பட்டுள்ளது",
  "Try the next highlighted date in the strip above.":
    "மேலே உள்ள பட்டியில் அடுத்த சிறப்பிக்கப்பட்ட நாளை முயற்சிக்கவும்.",
  "There are no open days in the next two weeks. Call the shop if you need a special arrangement.":
    "அடுத்த இரண்டு வாரங்களில் திறந்த நாட்கள் இல்லை. சிறப்பு ஏற்பாடு தேவைப்பட்டால் கடையை அழைக்கவும்.",
  "Your details": "உங்கள் விவரங்கள்",
  "Change time": "நேரத்தை மாற்று",
  "Your name": "உங்கள் பெயர்",
  "Phone number": "தொலைபேசி எண்",
  "Sri Lankan mobile": "இலங்கை மொபைல்",
  "Note for the barber": "முடிதிருத்துபவருக்கான குறிப்பு",
  Optional: "விருப்பமானது",
  "Anything we should know?": "நாங்கள் தெரிந்துகொள்ள வேண்டியது ஏதேனும் உள்ளதா?",
  "Appointment fee": "முன்பதிவு கட்டணம்",
  Free: "இலவசம்",
  "I agree to the shop's booking and cancellation rules.":
    "கடையின் முன்பதிவு மற்றும் ரத்து விதிகளுக்கு நான் ஒப்புக்கொள்கிறேன்.",
  "I can cancel online up to {cutoff} before my appointment.":
    "எனது சந்திப்புக்கு {cutoff} முன்பு வரை ஆன்லைனில் ரத்து செய்யலாம்.",
  "Online cancellation is not available; call the shop instead.":
    "ஆன்லைன் ரத்து கிடையாது; அதற்குப் பதிலாக கடையை அழைக்கவும்.",
  "Confirm booking": "முன்பதிவை உறுதிப்படுத்து",
  Confirming: "உறுதிப்படுத்துகிறது",
  "Choose a service": "சேவையைத் தேர்ந்தெடுங்கள்",
  "{count} services": "{count} சேவைகள்",
  "Book appointment": "முன்பதிவு செய்",
  "We could not load this shop.": "இந்தக் கடையை ஏற்ற முடியவில்லை.",
  "Go to the bookbarber.lk home page":
    "bookbarber.lk முகப்புப் பக்கத்திற்குச் செல்லவும்",
  "Booking reference": "முன்பதிவு குறிப்பு எண்",
  "We could not load this booking.": "இந்த முன்பதிவை ஏற்ற முடியவில்லை.",
  "Booking links expire 30 days after the appointment. If you need help,":
    "முன்பதிவு இணைப்புகள் சந்திப்புக்குப் பிறகு 30 நாட்களில் காலாவதியாகும். உதவி தேவைப்பட்டால்,",
  "find your booking by reference":
    "குறிப்பு எண் மூலம் உங்கள் முன்பதிவைக் கண்டறியுங்கள்",
  "starting in less than an hour": "ஒரு மணி நேரத்திற்குள் தொடங்குகிறது",
  "starting in about an hour": "சுமார் ஒரு மணி நேரத்தில் தொடங்குகிறது",
  "starting in about {hours} hours": "சுமார் {hours} மணி நேரத்தில் தொடங்குகிறது",
  "Your appointment is {when}": "உங்கள் சந்திப்பு {when}",
  "{service} with {barber} at {time}, {date}.":
    "{date} அன்று {time} மணிக்கு {barber} உடன் {service}.",
  "Add it to your calendar so the reminder reaches you.":
    "நினைவூட்டல் உங்களை அடைய அதை உங்கள் நாட்காட்டியில் சேர்க்கவும்.",
  "Request sent": "கோரிக்கை அனுப்பப்பட்டது",
  "You are booked": "நீங்கள் முன்பதிவு செய்துவிட்டீர்கள்",
  "Save this page — it is your booking link. The shop also has your phone number.":
    "இந்தப் பக்கத்தைச் சேமிக்கவும் — இதுவே உங்கள் முன்பதிவு இணைப்பு. கடையிடம் உங்கள் தொலைபேசி எண்ணும் உள்ளது.",
  "Waiting for the shop to confirm": "கடை உறுதிப்படுத்த காத்திருக்கிறது",
  "This shop reviews requests. You will get a call or message if the time changes.":
    "இந்தக் கடை கோரிக்கைகளைப் பரிசீலிக்கிறது. நேரம் மாறினால் உங்களுக்கு அழைப்பு அல்லது செய்தி வரும்.",
  "Add to calendar": "நாட்காட்டியில் சேர்",
  Share: "பகிர்",
  "Calendar reminder": "நாட்காட்டி நினைவூட்டல்",
  "Calendar reminder time": "நாட்காட்டி நினைவூட்டல் நேரம்",
  "No reminder": "நினைவூட்டல் இல்லை",
  "15 minutes before": "15 நிமிடங்களுக்கு முன்",
  "30 minutes before": "30 நிமிடங்களுக்கு முன்",
  "1 hour before": "1 மணி நேரத்திற்கு முன்",
  "2 hours before": "2 மணி நேரத்திற்கு முன்",
  "Book this again": "இதை மீண்டும் முன்பதிவு செய்யுங்கள்",
  "Opens a new booking at {shop} with {service} prefilled. You can change the service, barber, day or time before confirming.":
    "{shop} இல் {service} முன்கூட்டியே நிரப்பப்பட்ட புதிய முன்பதிவைத் திறக்கும். உறுதிப்படுத்தும் முன் சேவை, முடிதிருத்துபவர், நாள் அல்லது நேரத்தை மாற்றலாம்.",
  "Book again": "மீண்டும் முன்பதிவு",
  "Need a different time?": "வேறு நேரம் தேவையா?",
  "Rescheduling closes {cutoff} before the appointment.":
    "சந்திப்புக்கு {cutoff} முன்பு வரை மறுசீரமைப்பு செய்யலாம்.",
  Reschedule: "மறுசீரமை",
  "Need to change something? Call the shop and they will sort it out.":
    "ஏதாவது மாற்ற வேண்டுமா? கடையை அழைக்கவும், அவர்கள் சரிசெய்வார்கள்.",
  "Save this page. This link is the only way to manage the booking online and expires 30 days after your appointment.":
    "இந்தப் பக்கத்தைச் சேமிக்கவும். ஆன்லைனில் முன்பதிவை நிர்வகிக்க இதுவே ஒரே வழி, மேலும் இது சந்திப்புக்குப் பிறகு 30 நாட்களில் காலாவதியாகும்.",
  "New time confirmed.": "புதிய நேரம் உறுதிசெய்யப்பட்டது.",
  "Your booking reference has not changed.":
    "உங்கள் முன்பதிவு குறிப்பு எண் மாறவில்லை.",
  "Could not change the time": "நேரத்தை மாற்ற முடியவில்லை",
  "Please try another slot.": "வேறு நேரத்தை முயற்சிக்கவும்.",
  "Pick a new time first.": "முதலில் புதிய நேரத்தைத் தேர்ந்தெடுங்கள்.",
  "Visit shop": "கடையைப் பார்",
  "Call shop": "கடையை அழை",
  Service: "சேவை",
  Barber: "முடிதிருத்துபவர்",
  Duration: "கால அளவு",
  Name: "பெயர்",
  Phone: "தொலைபேசி",
  "Your note": "உங்கள் குறிப்பு",
  "the shop": "கடை",
  "Service price": "சேவை விலை",
  "This booking is {status}{reason}. You are welcome to book a new time.":
    "இந்த முன்பதிவு {status}{reason}. புதிய நேரத்தை முன்பதிவு செய்ய வரவேற்கிறோம்.",
  "Pick a new time": "புதிய நேரத்தைத் தேர்ந்தெடுங்கள்",
  "Currently {date} at {time}": "தற்போது {date} அன்று {time} மணிக்கு",
  "Confirm new time": "புதிய நேரத்தை உறுதிசெய்",
  "No open times on this day. Try another date above.":
    "இந்த நாளில் திறந்த நேரங்கள் இல்லை. மேலே வேறு தேதியை முயற்சிக்கவும்.",
  "View shop": "கடையைப் பார்",
  "Walk-in queue": "நேரடி வருகை வரிசை",
  "Join today's queue from your phone.":
    "உங்கள் மொபைலில் இருந்து இன்றைய வரிசையில் சேரவும்.",
  "In chair": "நாற்காலியில்",
  "Est. wait": "மதிப். காத்திருப்பு",
  "Walk-ins are closed right now": "நேரடி வருகைகள் இப்போது மூடப்பட்டுள்ளன",
  "This shop is paused and is not taking queue tickets.":
    "இந்தக் கடை இடைநிறுத்தப்பட்டுள்ளது, வரிசை டிக்கெட்டுகளை ஏற்கவில்லை.",
  "The shop has turned off walk-ins for now. You can still book an appointment ahead.":
    "கடை இப்போது நேரடி வருகைகளை நிறுத்தியுள்ளது. நீங்கள் இன்னும் முன்கூட்டியே முன்பதிவு செய்யலாம்.",
  "Join today's queue": "இன்றைய வரிசையில் சேரவும்",
  "We'll give you a ticket number. The shop serves walk-ins in arrival order, so keep this page open to follow your place.":
    "உங்களுக்கு டிக்கெட் எண் தருவோம். கடை வரும் வரிசைப்படி நேரடி வருகையாளர்களுக்கு சேவை செய்கிறது, எனவே உங்கள் இடத்தை அறிய இந்தப் பக்கத்தைத் திறந்து வைக்கவும்.",
  "Name for the barber": "முடிதிருத்துபவருக்கான பெயர்",
  "So the shop can reach you": "கடை உங்களைத் தொடர்புகொள்ள",
  "Could not join the queue. Please try again.":
    "வரிசையில் சேர முடியவில்லை. மீண்டும் முயற்சிக்கவும்.",
  "Get my queue ticket": "எனது வரிசை டிக்கெட்டைப் பெறு",
  "We could not refresh your ticket. Check your connection and try again.":
    "உங்கள் டிக்கெட்டைப் புதுப்பிக்க முடியவில்லை. இணைப்பைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்.",
  "You're in the chair": "நீங்கள் இப்போது நாற்காலியில்",
  "All done — thanks for visiting": "முடிந்தது — வந்ததற்கு நன்றி",
  "This ticket is no longer active": "இந்த டிக்கெட் இனி செயலில் இல்லை",
  "You're next in line": "அடுத்தது நீங்கள்தான்",
  "{count} ahead of you": "உங்களுக்கு முன் {count} பேர்",
  "Your queue ticket": "உங்கள் வரிசை டிக்கெட்",
  arrived: "வந்துள்ளார்",
  "in progress": "செயலில்",
  completed: "முடிந்தது",
  cancelled: "ரத்து",
  "no show": "வரவில்லை",
  "under 5 minutes": "5 நிமிடங்களுக்கும் குறைவு",
  "about {minutes} minutes": "சுமார் {minutes} நிமிடங்கள்",
  "The shop will call your name.": "கடை உங்கள் பெயரை அழைக்கும்.",
  "Next available": "அடுத்து கிடைக்கும்",
  Joined: "சேர்ந்தது",
  "Updated {time} · refreshes every 20s":
    "புதுப்பிக்கப்பட்டது {time} · 20 வினாடிகளுக்கு ஒருமுறை புதுப்பிக்கும்",
  "Book another visit": "மற்றொரு வருகையை முன்பதிவு செய்யுங்கள்",
  "Find your booking": "உங்கள் முன்பதிவைக் கண்டறியுங்கள்",
  "Enter the shop link and the details you booked with. We will open your booking page where you can cancel or pick a new time.":
    "கடை இணைப்பையும் நீங்கள் முன்பதிவு செய்த விவரங்களையும் உள்ளிடுங்கள். ரத்து செய்ய அல்லது புதிய நேரத்தைத் தேர்ந்தெடுக்க உங்கள் முன்பதிவுப் பக்கத்தைத் திறப்போம்.",
  "Shop link": "கடை இணைப்பு",
  "The part after /shop/": "/shop/ க்குப் பிறகு உள்ள பகுதி",
  "Looks like BK-ABC123": "BK-ABC123 போல",
  "Used for the booking": "முன்பதிவுக்குப் பயன்படுத்தியது",
  "Your booking link is the easiest way back. If you saved it, open it directly. Booking links expire 30 days after the appointment.":
    "உங்கள் முன்பதிவு இணைப்பே திரும்ப வர எளிதான வழி. சேமித்திருந்தால் அதை நேரடியாகத் திறக்கவும். முன்பதிவு இணைப்புகள் சந்திப்புக்குப் பிறகு 30 நாட்களில் காலாவதியாகும்.",
  "We only show a booking when the reference and phone number match. The shop never sees this search.":
    "குறிப்பு எண்ணும் தொலைபேசி எண்ணும் பொருந்தினால் மட்டுமே முன்பதிவைக் காட்டுவோம். இந்தத் தேடலைக் கடை ஒருபோதும் பார்க்காது.",
  "We could not find that booking. Check the details and try again.":
    "அந்த முன்பதிவைக் கண்டறிய முடியவில்லை. விவரங்களைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்.",
  "Enter the shop link.": "கடை இணைப்பை உள்ளிடுங்கள்.",
  "Enter your booking reference.":
    "உங்கள் முன்பதிவு குறிப்பு எண்ணை உள்ளிடுங்கள்.",
  "Enter the phone number used for the booking.":
    "முன்பதிவுக்குப் பயன்படுத்திய தொலைபேசி எண்ணை உள்ளிடுங்கள்.",
  "Built for barbershops": "முடிதிருத்தும் கடைகளுக்காக உருவாக்கப்பட்டது",
  "Your chairs, booked.": "உங்கள் நாற்காலிகள், முன்பதிவு செய்யப்பட்டன.",
  "Your day, calm.": "உங்கள் நாள், அமைதி.",
  "bookbarber.lk gives Sri Lankan barbershops a booking page customers actually use, and a dashboard that keeps the day moving.":
    "bookbarber.lk இலங்கை முடிதிருத்தும் கடைகளுக்கு வாடிக்கையாளர்கள் உண்மையில் பயன்படுத்தும் முன்பதிவுப் பக்கத்தையும், நாளை சீராக நடத்தும் டாஷ்போர்டையும் வழங்குகிறது.",
  "Live availability that never double-books a barber":
    "ஒரு முடிதிருத்துபவரை இரட்டை முன்பதிவு செய்யாத நேரலை இருப்பு",
  "Walk-ins, approvals and today's queue in one screen":
    "நேரடி வருகைகள், ஒப்புதல்கள் மற்றும் இன்றைய வரிசை ஒரே திரையில்",
  "Share your booking link on WhatsApp and Instagram":
    "உங்கள் முன்பதிவு இணைப்பை WhatsApp மற்றும் Instagram இல் பகிருங்கள்",
  "Built for Sri Lankan phone numbers and LKR pricing":
    "இலங்கை தொலைபேசி எண்கள் மற்றும் LKR விலைக்காக உருவாக்கப்பட்டது",
  "Manage today's queue, your services and your booking link.":
    "இன்றைய வரிசை, உங்கள் சேவைகள் மற்றும் முன்பதிவு இணைப்பை நிர்வகிக்கவும்.",
  "New to bookbarber.lk?": "bookbarber.lk புதியதா?",
  "Create an account": "கணக்கை உருவாக்கு",
  Email: "மின்னஞ்சல்",
  Password: "கடவுச்சொல்",
  "Forgot?": "மறந்துவிட்டதா?",
  "Welcome back.": "மீண்டும் வரவேற்கிறோம்.",
  "Welcome back, {name}": "மீண்டும் வரவேற்கிறோம், {name}",
  "Barber at {shop}": "{shop} இல் பார்பர்",
  "Could not sign in.": "உள்நுழைய முடியவில்லை.",
  Platform: "தளம்",
  Overview: "மேலோட்டம்",
  Shops: "கடைகள்",
  Appointments: "முன்பதிவுகள்",
  "Create shop": "கடையை உருவாக்கு",
  Dashboard: "டாஷ்போர்டு",
  Upcoming: "வரவிருக்கும்",
  Add: "சேர்",
  Services: "சேவைகள்",
  More: "மேலும்",
  Stats: "புள்ளிவிவரங்கள்",
  "Share & QR": "பகிர்வு & QR",
  Settings: "அமைப்புகள்",
  Owner: "உரிமையாளர்",
  "Shop tools": "கடை கருவிகள்",
  "View public page": "பொதுப் பக்கத்தைப் பார்",
  Active: "செயலில்",
  Paused: "இடைநிறுத்தப்பட்டது",
  "Switch shop": "கடையை மாற்று",
  Pending: "நிலுவையில்",
  Confirmed: "உறுதிசெய்யப்பட்டது",
  Arrived: "வந்துள்ளார்",
  Completed: "முடிந்தது",
  Cancelled: "ரத்து செய்யப்பட்டது",
  Rejected: "நிராகரிக்கப்பட்டது",
  "No-show": "வரவில்லை",
  Confirm: "உறுதிசெய்",
  Reject: "நிராகரி",
  Start: "தொடங்கு",
  Complete: "முடி",
  "Create your account": "உங்கள் கணக்கை உருவாக்குங்கள்",
  "Set up your barbershop in a few minutes. No card required.":
    "சில நிமிடங்களில் உங்கள் முடிதிருத்தும் கடையை அமைக்கவும். அட்டை தேவையில்லை.",
  "Already have an account?": "ஏற்கனவே கணக்கு உள்ளதா?",
  "Full name": "முழுப் பெயர்",
  "At least 8 characters": "குறைந்தது 8 எழுத்துகள்",
  "Confirm password": "கடவுச்சொல்லை உறுதிசெய்",
  "Create account": "கணக்கை உருவாக்கு",
  "Check your inbox": "உங்கள் இன்பாக்ஸைப் பாருங்கள்",
  "Confirm your email address to finish creating your account.":
    "உங்கள் கணக்கை உருவாக்கி முடிக்க உங்கள் மின்னஞ்சல் முகவரியை உறுதிசெய்யுங்கள்.",
  "We sent a confirmation link to {email}. Open it, then sign in.":
    "{email} க்கு உறுதிப்படுத்தல் இணைப்பை அனுப்பியுள்ளோம். அதைத் திறந்து, பிறகு உள்நுழையுங்கள்.",
  "Go to sign in": "உள்நுழைவுக்குச் செல்",
  "Enter your full name.": "உங்கள் முழுப் பெயரை உள்ளிடுங்கள்.",
  "Use at least 8 characters.":
    "குறைந்தது 8 எழுத்துகளைப் பயன்படுத்துங்கள்.",
  "Passwords do not match.": "கடவுச்சொற்கள் பொருந்தவில்லை.",
  "Enter your email address.": "உங்கள் மின்னஞ்சல் முகவரியை உள்ளிடுங்கள்.",
  "Enter your password.": "உங்கள் கடவுச்சொல்லை உள்ளிடுங்கள்.",
  "Could not sign up.": "பதிவு செய்ய முடியவில்லை.",
  " (pending)": " (நிலுவையில்)",
  "pay at shop": "கடையில் பணம் செலுத்துங்கள்",
  "Cancel with a reason": "காரணத்துடன் ரத்து செய்",
  "Reason (optional). The customer may see this.":
    "காரணம் (விருப்பம்). வாடிக்கையாளர் இதைப் பார்க்கலாம்.",
  "Install bookbarber.lk": "bookbarber.lk ஐ நிறுவு",
  "One tap from your home screen. Book faster next time.":
    "உங்கள் முகப்புத் திரையிலிருந்து ஒரு தட்டல். அடுத்த முறை வேகமாக முன்பதிவு செய்யுங்கள்.",
  Install: "நிறுவு",
  "Not now": "இப்போது வேண்டாம்",
  Tap: "தட்டுங்கள்",
  "Share, then": "பகிர், பிறகு",
  "Add to Home Screen": "முகப்புத் திரையில் சேர்",
  "Got it": "புரிந்தது",
  "Dismiss install prompt": "நிறுவல் கோரிக்கையை நிராகரி",
  "Waiting for approval": "ஒப்புதலுக்காகக் காத்திருக்கிறது",
  "Your email is confirmed and your shop request has been received. A platform administrator has to approve the shop before your dashboard and public booking page go live.":
    "உங்கள் மின்னஞ்சல் உறுதிசெய்யப்பட்டுள்ளது, உங்கள் கடை கோரிக்கை பெறப்பட்டுள்ளது. உங்கள் டாஷ்போர்டும் பொது முன்பதிவுப் பக்கமும் செயலுக்கு வரும் முன் தள நிர்வாகி கடையை ஒப்புதல் செய்ய வேண்டும்.",
  "Check again": "மீண்டும் சரிபார்",
  "Set up your shop.": "உங்கள் கடையை அமைக்கவும்.",
  "Take bookings today.": "இன்றே முன்பதிவுகளைப் பெறுங்கள்.",
  "One account can run more than one shop. You can invite barbers and fine-tune every rule once you are in.":
    "ஒரு கணக்கால் ஒன்றுக்கு மேற்பட்ட கடைகளை நடத்தலாம். உள்நுழைந்த பிறகு முடிதிருத்துபவர்களை அழைத்து ஒவ்வொரு விதியையும் சரிசெய்யலாம்.",
  "A public booking page at /shop/your-shop":
    "/shop/your-shop இல் பொது முன்பதிவுப் பக்கம்",
  "Live availability that cannot double-book a barber":
    "ஒரு முடிதிருத்துபவரை இரட்டை முன்பதிவு செய்ய முடியாத நேரலை இருப்பு",
  "Walk-ins, approvals and today's queue on one screen":
    "நேரடி வருகைகள், ஒப்புதல்கள் மற்றும் இன்றைய வரிசை ஒரே திரையில்",
  "Share your link on WhatsApp and Instagram":
    "உங்கள் இணைப்பை WhatsApp மற்றும் Instagram இல் பகிருங்கள்",
  "Create your shop": "உங்கள் கடையை உருவாக்குங்கள்",
  "Start with the name and public link. You can change them later.":
    "பெயரும் பொது இணைப்பும் கொண்டு தொடங்குங்கள். பிறகு அவற்றை மாற்றலாம்.",
  "Self-service shop creation is currently closed. Ask the bookbarber.lk team to set up your shop, then refresh this page.":
    "சுயசேவை கடை உருவாக்கம் இப்போது மூடப்பட்டுள்ளது. உங்கள் கடையை அமைக்க bookbarber.lk குழுவைக் கேட்டு இந்தப் பக்கத்தைப் புதுப்பிக்கவும்.",
  "Enter your shop name.": "உங்கள் கடையின் பெயரை உள்ளிடுங்கள்.",
  "Use a link of 3–40 lowercase letters, numbers or hyphens.":
    "சிற்றெழுத்துகள், எண்கள் அல்லது இணைப்புக்கோடுகளால் 3–40 எழுத்து இணைப்பைப் பயன்படுத்துங்கள்.",
  "Shop name": "கடையின் பெயர்",
  "Public link": "பொது இணைப்பு",
  "Your shop stays hidden from customers until a platform administrator approves it. You can set up services and hours in the meantime.":
    "தள நிர்வாகி ஒப்புதல் அளிக்கும் வரை உங்கள் கடை வாடிக்கையாளர்களிடமிருந்து மறைக்கப்பட்டிருக்கும். அதுவரை சேவைகளையும் நேரங்களையும் அமைக்கலாம்.",
  "Shop request sent.": "கடை கோரிக்கை அனுப்பப்பட்டது.",
  "A platform administrator will review and approve your shop.":
    "தள நிர்வாகி உங்கள் கடையைப் பரிசீலித்து ஒப்புதல் அளிப்பார்.",
  "Could not create the shop. Please try again.":
    "கடையை உருவாக்க முடியவில்லை. மீண்டும் முயற்சிக்கவும்.",
  Accounts: "கணக்குகள்",
  "Every completed job and what you collected.":
    "நிறைவேற்றிய ஒவ்வொரு வேலையும் நீங்கள் வசூலித்த தொகையும்.",
  "Record payment": "பணம் பதிவு செய்",
  quoted: "மதிப்பிடப்பட்டது",
  "Amount charged ({currency})": "வசூலித்த தொகை ({currency})",
  "Tip (optional)": "டிப் (விருப்பமானது)",
  "Payment method": "கட்டண முறை",
  Cash: "பணம்",
  Card: "அட்டை",
  Transfer: "பணப் பரிமாற்றம்",
  "Total collected": "மொத்த வசூல்",
  "Mark completed": "நிறைவு எனக் குறி",
  Collected: "வசூல்",
  tip: "டிப்",
  jobs: "வேலைகள்",
  Jobs: "வேலைகள்",
  Tips: "டிப்கள்",
  Gratuities: "நுனிப்புல்",
  "Total in": "மொத்த வரவு",
  "Average ticket": "சராசரி கட்டணம்",
  "per job": "ஒரு வேலைக்கு",
  "Export CSV": "CSV ஏற்றுமதி",
  Report: "அறிக்கை",
  "Hide report": "அறிக்கையை மறை",
  "Income report": "வருமான அறிக்கை",
  "By barber": "முடிதிருத்துபவர் வாரியாக",
  "By service": "சேவை வாரியாக",
  "By payment method": "கட்டண முறை வாரியாக",
  "All barbers": "அனைத்து முடிதிருத்துபவர்கள்",
  From: "முதல்",
  To: "வரை",
  "7 days": "7 நாட்கள்",
  "This month": "இந்த மாதம்",
  "Last month": "கடந்த மாதம்",
  "No completed jobs in this range": "இந்த கால வரம்பில் நிறைவேற்றிய வேலைகள் இல்லை",
  "Finish a booking and enter the amount collected; it will appear here.":
    "முன்பதிவை நிறைவு செய்து வசூலித்த தொகையை உள்ளிடுங்கள்; அது இங்கே தோன்றும்.",
  "Could not load the accounts.": "கணக்குகளை ஏற்ற முடியவில்லை.",
  "Accounts are available to the shop owner.": "கணக்குகள் கடை உரிமையாளருக்கு மட்டும்.",
  "Not recorded": "பதிவு செய்யப்படவில்லை",
  "Generated {when} by bookbarber.lk":
    "bookbarber.lk ஆல் {when} உருவாக்கப்பட்டது",
  "All amounts in {currency}": "அனைத்து தொகைகளும் {currency} இல்",
  Customer: "வாடிக்கையாளர்",
  Reference: "குறிப்பு",
  Charge: "வசூல்",
  Total: "மொத்தம்",
  Method: "முறை",
  Print: "அச்சிடு",
};

const dictionaries: Record<Exclude<Lang, "en">, Dict> = { si, ta };

function applyVars(entry: string, vars?: Vars): string {
  if (!vars) return entry;
  return entry.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in vars ? String(vars[key]) : match,
  );
}

export function translate(lang: Lang, text: string, vars?: Vars): string {
  const entry = lang === "en" ? undefined : dictionaries[lang][text];
  return applyVars(entry ?? text, vars);
}

function detectLang(): Lang {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "en" || saved === "si" || saved === "ta") return saved;
  } catch {
    /* Storage can be blocked in private mode. */
  }
  const candidates =
    typeof navigator === "undefined"
      ? []
      : (navigator.languages ?? [navigator.language]);
  for (const candidate of candidates) {
    const base = candidate.toLowerCase().split("-")[0];
    if (base === "si" || base === "ta") return base;
  }
  return "en";
}

type I18nValue = {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (text: string, vars?: Vars) => string;
};

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(detectLang);

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      window.localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      /* The in-memory language still applies for this visit. */
    }
  }, [lang]);

  const setLang = useCallback((next: Lang) => setLangState(next), []);
  const t = useCallback(
    (text: string, vars?: Vars) => translate(lang, text, vars),
    [lang],
  );

  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useI18n must be used inside I18nProvider");
  return value;
}
