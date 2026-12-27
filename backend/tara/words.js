// The words Tara knows, by meaning. English, Roman Hindi, Hindi, some Bengali.
// Hindi and Bengali wording has not been checked by a native speaker.
const W = {
  SALE: "business takings popular sale sales sell selling sells sold bikri bikree bikhri bika biki bike bikaa bikta bikti bikte bik becha bechi beche bech revenue turnover dhandha dhanda बिक्री सेल बिका बिकी बिके बिकता बिकती बिकते बिक बेचा बेची बेचे धंधा বিক্রি বিক্রয় সেল",
  FSALE: "bikega bikegi bikenge bikegee बिकेगा बिकेगी बिकेंगे বিকোবে",
  EARN: "kamai kamaya kamayi earn earned earning earnings income कमाई कमाया आमदनी aamdani আয়",
  CASH: "cash nakad nagad naqad कैश नकद নগদ ক্যাশ",
  UPI: "upi gpay phonepe paytm bhim online googlepay यूपीआई यूपीआइ ऑनलाइन पेटीएम फोनपे ইউপিআই অনলাইন",
  CREDIT: "credit udhaar udhar udhari udhaari khata उधार उधारी खाता ধার",
  DUE: "due dues owe owes owed outstanding balance balances phasa phansa fasa fansa फंसा फसा pending unpaid lena लेना पाওনা পাওনা",
  LEFTOVER: "baki baaki baqi बाकी बाक़ी বাকি",
  PAID: "paid pay pays paying", REPAY: "repaid repay repayment repayments jama chukaya chukaye जमा चुकाया चुकाए জমা",
  REFUND: "refund refunds refunded return returns returned wapas vapas waapas wapasi लौटाया लौटाए वापस वापसी रिफंड ফেরত",
  PROFIT: "profit profits munafa munaafa fayda faida margin मुनाफा मुनाफ़ा फायदा प्रॉफिट लाभ লাভ মুনাফা",
  DISCOUNT: "discount discounts chhoot छूट डिस्काउंट ছাড়",
  STOCK: "stock stocks inventory left remaining available bacha bachi bache bachaa स्टॉक स्टाक बचा बची बचे মজুদ স্টক আছে",
  OUT: "unavailable khali खाली khatam khatm khtm finished finish finishes finishing empty ख़त्म खत्म খতম",
  LOW: "low कम kam kum কম",
  EXPIRY: "expire expires expiring expiry expired एक्सपायर एक्सपायरी মেয়াদ",
  // WASTE: someone threw it away or wrote it off. ROT: it is going bad, or a way of saying that it just lies there.
  WASTE: "waste wasted wastage barbad barbaad phenk phenka phenkna phenki phenke fenka fekna fenkna phekna pheka discard discarded dumped trashed बर्बाद बरबाद फेंका फेंकी फेंके नुकसान nuksan nuksaan নষ্ট",
  ROT: "kharab damage damaged broken toota tute टूटा टूटे rotten rotting sad sada sadi sade sadd सड़ सड़ा सड़ी सड़े spoiled spoilt खराब",
  FAST: "most best top highest fastest fast zyada jyada jyaada ziada maximum ज्यादा ज़्यादा सबसे_ज्यादा বেশি",
  SLOW: "hardly rarely slow slowest least lowest worst minimum",
  NOT: "not no zero without bina बिना nahi nahin nahii na never didnt isnt arent wont hasnt havent hadnt wasnt werent doesnt नहीं नही না",
  ATALL: "bilkul बिल्कुल बिलकुल একদম",
  DEAD: "dead unsold",
  BOUGHT: "bought buys purchased kharida kharidi kharide kharidta kharidti kharidte kharidari khareeda khareedi khareede khareedta khareedari खरीदा खरीदी खरीदे खरीदता खरीदती खरीदते खरीदारी खरीददारी কিনেছে কিনল",
  OUTSIDE: "weather mausam mausum barish baarish rain raining rainy temperature cricket ipl news khabar khabrein movie joke chutkula election horoscope rashifal मौसम बारिश तापमान क्रिकेट खबर खबरें चुनाव चुटकुला राशिफल আবহাওয়া বৃষ্টি",
  ORDER: "refill refilling lana laana laani lani लाना लानी order orders ordering reorder restock mangwana mangwani mangwau mangwaun mangana mangaana mangwaoon mangau buy purchase kharidna kharidni kharidu mangwaye mangvana mangvani mangwane mangvane kharidne मंगवाने मंगाने खरीदने मंगवाना मंगवानी मंगवाऊं मंगाना मंगाऊं खरीदना ऑर्डर आर्डर অর্ডার আনতে আনাব",
  FUTURE: "aayenge aayega aayegi aaenge आएंगे आएगा आएगी will expected expect forecast predict prediction estimate estimated likely might going hoga hogi honge hogaa ummeed ummid umeed guess andaza andaaza andaz aane_wala होगा होगी होंगे उम्मीद अंदाजा अंदाज़ा अनुमान হবে",
  PAST: "did was were have has had hua hui huye hue thi tha the_past kiya kiye liya diya diye हुआ हुई हुए थी था थे किया किए लिया হয়েছে হয়েছিল ছিল হলো করেছি",
  GAVE: "give gave given giving diya diye dia di दिया दिए दी দিয়েছি দিলাম",
  COLLECT: "received receive collect collected collection collections came aaya aayi aaye aya aayaa mila mile mili galla आया आयी आई आए मिला मिली मिले गल्ला এসেছে পেয়েছি এলো",
  SOFAR: "sofar",
  WHY: "why kyun kyon kyo kyu kyoon क्यों क्यूं কেন",
  COMPARE: "better worse behtar बेहतर compare compared comparison versus vs than tulna mukable muqable mukabale तुलना मुकाबले তুলনা তুলনায়",
  REPORT: "report reports रिपोर्ट রিপোর্ট",
  WHICH: "which kaunsa kaunsi kaunse kaun konsa konsi kon kis kin कौनसा कौनसी कौन किस কোন কোনটা",
  DELIVERY: "delivery supplier wholesaler distributor mandi supply मंडी डिलीवरी सप्लायर ডেলিভারি",
  LAST_LONG: "चलेंगे chalenge_ chalega chalegi chalenge चलेगा चलेगी চলবে",
  UNITS: "units unit quantity",
  MONEY: "rupees rupee rupaye rupay rupee rs amount value money paisa paise rupaiya रुपये रुपए रुपया पैसा पैसे টাকা",
  TODAY: "today todays tonight aaj aj आज আজ আজকে আজকের", KAL: "kal kl कल কাল", PARSO: "parso parson परसों পরশু", YESTERDAY: "yesterday yesterdays গতকাল", TOMORROW: "tomorrow আগামীকাল",
  CHALTA: "chalta chalti chalte moves moving चलता चलती चलते", DAYBEFORE: "daybefore", TOTAL: "total overall kul कुल टोटल মোট",
  DAY: "day days din dino dinon दिन दिनों দিন দিনে", WEEK: "week weeks weekly hafte hafta hafton hafto haftey saptah हफ्ते हफ्ता हफ़्ते सप्ताह সপ্তাহ সপ্তাহে", MONTH: "month months monthly mahine mahina maheene mahinay mahino महीने महीना माह মাস মাসে",
  THIS: "this current is iss chalu इस এই", LAST: "last previous past pichhle pichle pichhla pichla pichhli pichli gaye guzre पिछले पिछला पिछली गत গত", NEXT: "next coming upcoming agle agla agli aanewale aglay अगले अगला अगली आने_वाले আগামী পরের",
  WRITE: "add create delete update change edit remove record enter reduce increase decrease mark cancel insert deduct set save send write put_ mita mitao मिटा मिटाओ jodo jod likho likh hatao hata badlo badal banao bana daalo daal ghatao ghata badhao badha bhejo bhej kaato kaat dalo dal_do जोड़ो जोड़ लिखो लिख हटाओ हटा बदलो बदल बनाओ बना डालो डाल घटाओ घटा बढ़ाओ बढ़ा भेजो भेज যোগ মুছে লেখো লিখে বানাও",
  GIVE_ME: "do dijiye dedo de दो दीजिए दे দাও", TELL: "batao bata bataiye batana dikhao dikha dikhana sunao suna tell show बताओ बता बताइए बताना दिखाओ दिखा सुनाओ বলো বলুন দেখাও",
  BILL: "bill bills invoice बिल", HELP: "help madad मदद সাহায্য", HELLO: "hello hi hey namaste namaskar नमस्ते नमस्कार হ্যালো নমস্কার", THANKS: "thanks thank dhanyavad shukriya धन्यवाद शुक्रिया ধন্যবাদ",
  ONLY: "only sirf bas keval just सिर्फ बस केवल শুধু", BOTH: "both dono दोनों দুটোই", ALL: "all sab sabhi saare sare सब सभी सारे সব", PRICE: "price cost costs rate mrp kimat keemat daam bhav भाव कीमत दाम रेट দাম", GOODSIN: "goodsin", CUSTOMER: "customer customers visitor visitors footfall grahak grahko grahakon ग्राहक ग्राहकों কাস্টমার",
  // carries no meaning for the question
  "": `how much many what whats is are am i my me we our you your the a an of on in to for from at by it its that these those there be been being do does and or with about any some please kindly now currently shop store dukaan dukan dukaandar item items product products goods thing things article made make makes making gives back up out get got full whole should can could would need needed want wanted know so far till until up upto per each every one run runs running before after during between really still already good well number count list detail details who whom whose someone somebody anyone anybody anything something everything nothing nobody none everyone terms getting within payment payments market took taken give_ whom visit visited visiting increase_ extra higher high highest maximum max list outside history sa si plz pls kr kro krna krne krke bane bani banaye banaya esi aisi aisa aise esa ese hume humein hme hmko mjhe muje mje hamko bhaiya bhaiyya didi people peoples stuff hand handed drawer sitting sit brings bring open opened opening close closed closing count counts load part side line ready_ total_ customer_ need_ want_ between among per percent rate_ bad good_ nice great wow please_ thing_ kind type types sort top_ box_ boxes carton cartons dozen half full_ single double each_ every_ more_ less_ few_ many_ day_ time_ hour hours minute minutes moment while_ till_ since_ my_ mine_ yours his her its their them he she him it_ people_ men man_ woman lady friend family house home place way ways far near next_ past_ own sure maybe perhaps possible easy hard quick quickly simple exact correct wrong true real right_ left_ name names called call calls word words question answer reply message phone mobile app software computer machine screen page button number_ digit code_ popular_ demand hot_ busy free_ available_ person person's here where into onto through via off out_ up down over under above below again also always ever never_ just_ too very quite rather almost nearly enough such same other others another both_ either neither because since while until_ once twice now_ later soon early late ago today_ end ends ended begin beginning start started starting come comes coming_ go goes put puts take takes took keep kept keeping let lets see look looking check find found use used using help_ think say says said ask asking old new big small large little long short few several bit lot lots figure figures number numbers amounts sum sheet list_ data info information detail_ summary status position situation picture shelf shelves counter room storage place_ bought ready really_ actually exactly currently altogether im ive id youre lets dont cant couldnt wouldnt shall must may_ might_ else then_ besides instead of_ well_ fine sir madam hey_ oh um uh please_ quickly fast_ first second third final main_ usual usually normal normally average compared_ doing_ happen happened happening going_ customer's man guys bro boss tomorrow's shopping buying please tara hmm hm acha achha accha haan han yes suggest suggesting suggested suggestion suggestions recommend recommended ok okay right when if my mine us as more less much worth business money's doing gone went time then same period
 kitna kitni kitne kitnaa ktna kitny kya kyaa ka ki ke ko se mein me main mai par pe tak ab abhi hai hain he h ho hota hoti hote hone hue raha rahi rahe rha rhi rhe gaya gayi gaye gya jaye jayega jayegi maal mal samaan saman saamaan cheez cheezen cheeze mera meri mere mujhe mujh hum hamara hamari hamare hame humne maine apna apni apne paas pass wala wali wale waali waale bhi hi to toh aur ya jo woh wo yeh ye us un sabse bhai ji zara chahiye chaiye chahie chahye kar karna karu karun karo karte karta ke_liye liye dukaan ek packet packets pack packs pkt pkts piece pieces pcs peti box bottle bottles can cans bag bags kilo kg gram grams litre liter wise saal ab hisaab hisab aap ap kab kahan kahaan kaise kaisa kaisi lagta lagbhag approx approximately around itna itni itne utna dekho poora pura puri poori saara sara dena dene देना देने rakha rakhe pada padi pade hazaar daily roz roj rozana jaldi pehle pahle baad purana purani purane naya nayi naye chhota chhoti chhote chota choti chote bada badi bade koi ne lo chuka chuki chuke cheezein cheezen cheezon chijen chiz kinka kinki kinke kin_ hisse taraf wajah tareeka din_ khol kholo dekhu dekhun samaj laga lagi lage lagaya karke karne karwana milta milti milte milega milegi rakh rakhna rakhu dega degi denge dunga lunga lena_ leta leti lete leni karenge karunga band khula khuli khol_ ruk jaise jaisa jaisi vaise tabhi jab tab warna taaki kyunki isliye hamesha aksar shayad pakka zaroor jaroor jaldi_ dheere kuch kuchh kisi kiska kiski kiske kisko kisne kisse jis jiska inka unka inke unke iska iski iske uska uski uske isme usme inme unme aane aana jana jane aati aata aate jaata jaati dekhna bolna bolo samjhao samajh socha sochu log logon logo wahan yahan idhar udhar andar bahar upar neeche baje subah shaam sham dopahar raat raatko time_ waise phir fir abhi_ lekin magar agar matlab yaani sahi theek thik accha_ bahut bohot thoda thodi thode zyadatar kareeb karib takreeban kitnay kitani hota_ hona honi hone_ hoon hun raho rehta rehti rehte lena_ dena_ leke lekar aapka hamein humko mujhko unko usko isko sath saath alag wagera vagera bachcha maine_ chal chalo chalta nikla nikli nikle nikal nikalna gina ginti hisaabkitab poochna puchna
 ह हे हमे आप आपको बताइये सकते सकता सकती सके कि बने बनी बनाए कितना कितनी कितने क्या का की के को से में मे मैं पर तक अब अभी है हैं हो होता होती होते होने रहा रही रहे गया गयी गई गए जाए जाएगा माल सामान चीज चीजें चीज़ मेरा मेरी मेरे मुझे हम हमारा हमारी हमारे हमें हमने मैंने अपना अपनी अपने पास वाला वाली वाले भी ही तो और या जो वह वो यह ये सबसे जी जरा चाहिए कर करना करूं लिए एक पैकेट पीस किलो ग्राम लीटर बोतल दुकान आइटम हिसाब कब कैसे कैसा कैसी लगभग इतना इतनी पूरा पूरी सारा रखा रखे पड़ा पड़े पहले बाद सा सी सों चीजों चीजें चीज किन किनका पूरे करो ने लो लिस्ट पड़ जाएगी जाएंगे जायेगा भैया दीदी चुका चुकी चुके कैन बोरी डिब्बा डिब्बे थैला खोलो खोल खोलें देखो देखूं रखना रखो मिलता मिलती मिलेगा देगा देंगे लूं लेना_ लेता लेती लेते बंद खुला जैसे जैसा जब तब शायद जरूर ग्राहकों_ हाल हालत तरफ वजह लगता लगती लगा लगे करके करने कराना किया_ बनता बनती पुराना पुरानी पुराने नया नयी नई नए छोटा छोटी छोटे बड़ा बड़ी बड़े कोई कुछ किसी किसका किसकी किसके किसको किसने किससे जिस इनका उनका इनके उनके इसका इसकी इसके उसका उसकी उसके इसमें उसमें इनमें उनमें आने आना जाना जाने आती आता आते जाता जाती देखना बोलो समझाओ लोग लोगों यहां वहां अंदर बाहर ऊपर नीचे बजे सुबह शाम दोपहर रात फिर लेकिन मगर अगर मतलब यानी सही ठीक बहुत थोड़ा थोड़ी थोड़े करीब हूं हूँ रहता रहती रहते आपका हमको मुझको उनको उसको इसको साथ अलग वगैरह चलो चल निकला निकली निकल गिनती भाई बार ऐसा ऐसे वैसे होना होनी रोज जल्दी
 কত কতটা কতগুলো কি কী এর র টি টা গুলো আমার আমি আমরা আমাদের হয় হয়ে পর্যন্ত এখন এখনও প্যাকেট জিনিস মাল দোকান করতে হবে_না এ তে থেকে জন্য আর কোনো দিন_পর করা উচিত`,
};
export const LEXICON = new Map();
for (const [tag, words] of Object.entries(W)) for (const w of words.split(/\s+/)) if (w && !w.includes("_") && !LEXICON.has(clean(w))) LEXICON.set(clean(w), tag);
// Two meanings in one word
export const ALSO = new Map(Object.entries({ diya: ["PAST", "GAVE"], diye: ["PAST", "GAVE"], "दिया": ["PAST", "GAVE"], "दिए": ["PAST", "GAVE"], bika: ["SALE", "PAST"], biki: ["SALE", "PAST"], bike: ["SALE", "PAST"], sold: ["SALE", "PAST"], "बिका": ["SALE", "PAST"], "बिकी": ["SALE", "PAST"], "बिके": ["SALE", "PAST"], becha: ["SALE", "PAST"], "बेचा": ["SALE", "PAST"], kamaya: ["EARN", "PAST"], kamayi: ["EARN", "PAST"], "कमाया": ["EARN", "PAST"], aaya: ["COLLECT", "PAST"], "आया": ["COLLECT", "PAST"], owe: ["DUE"], bikega: ["SALE", "FUTURE"], bikegi: ["SALE", "FUTURE"], bikenge: ["SALE", "FUTURE"], "बिकेगा": ["SALE", "FUTURE"], "बिकेगी": ["SALE", "FUTURE"], "बिकेंगे": ["SALE", "FUTURE"] }).map(([k, v]) => [clean(k), v]));

// Longer sayings first; each becomes one mark.
export const PHRASES = [
  ["running low|run low|khatam hone wala|khatam hone wale|khatam hone wali|khatm hone wala|khatm hone wale|kam bacha|kam bache|kam bachi|kam ho gaya|kam ho raha|kam reh gaya|low stock|खत्म होने वाला|खत्म होने वाले|खत्म होने वाली|कम बचा|कम बचे|कम बची|কম আছে", "LOW"],
  ["not available|available nahi|उपलब्ध नहीं|out of stock|sold out|stock out|khatam ho gaya|khatam ho gaye|khatam ho gayi|khatam ho chuka|khatam ho chuke|khatam hai|khatam hain|खत्म हो गया|खत्म हो गए|खत्म हो गई|खत्म हो चुका|शेष नहीं|শেষ হয়ে গেছে", "OUT"],
  ["run out|runs out|running out|khatam ho jayega|khatam ho jayenge|khatam ho jayegi|khatam ho sakta|khatam ho sakte|khatam hoga|khatam honge|खत्म हो जाएगा|खत्म हो जाएंगे|खत्म होगा|खत्म हो सकता|खत्म हो सकते|শেষ হবে|শেষ হয়ে যাবে", "RUNOUT"],
  ["not selling|not sell|not sold|didnt sell|isnt selling|arent selling|no one is buying|nobody buys|nobody is buying|nahi bik|nahin bik|nahi bika|nahi bike|nahi bikta|nahin bika|bik nahi|bik hi nahi|नहीं बिक|नही बिक|नहीं बिका|नहीं बिके|नहीं बिकता|बिक नहीं|বিক্রি হচ্ছে না|বিক্রি হয়নি|bina bika|bina bike|bina biki|bina bika hua|बिना बिका|बिना बिके|बिना बिकी|move nahi ho|nahi hil raha|not moving|isnt moving|arent moving|lying around|sitting around|sitting on the shelf|sitting there|lying there|gathering dust|collecting dust|nobody buying|nobody is buying|no one buying", "DEAD"],
  ["slow moving|slow movers|slow mover|slow selling|slow sellers|slow seller|selling slowly|sells slowly|sell slowly|sold slowly|dheere dheere bik|dheere bik|dhire dhire bik|dhire bik|धीरे धीरे बिक|धीरे बिक", "SLOWSALE"],
  ["sabse kam|sab se kam|सबसे कम|সবচেয়ে কম|kam bik|kam bikta|kam bikti|kam bikte|kam biki|kam bika|कम बिक|कम बिकता|कम बिकती|कम बिकते|कम बिका|कम बिकी", "SLOW"],
  ["throw away|threw away|thrown away|throwing away|throw out|threw out|thrown out|write off|write offs|wrote off|written off|phenk diya|phenk di|phenk diye|phenkna pada|फेंक दिया|फेंक दी|फेंक दिए|फेंकना पड़ा", "WASTE"],
  ["gone bad|went bad", "ROT"],
  ["daal do|dal do|daal de|daal dijiye|डाल दो|डाल दीजिए", "WRITE"],
  ["share market|stock market", "OUTSIDE"],
  ["go bad|goes bad|going bad|kharab hone wala|kharab hone wale|kharab ho jayega|kharab ho jayenge|खराब होने वाला|खराब होने वाले|खराब हो जाएगा", "EXPIRY"],
  ["bikne wala|bikne wale|bikne wali|बिकने वाला|बिकने वाले|बिकने वाली", "SALE"],
  ["shopping list|order list|buying list|kharidari ki list", "ORDER"],
  ["the day before|day before that|day before|usse pehle|us se pehle|uske pehle|उससे पहले|उसके पहले", "DAYBEFORE"],
  ["ho jayega|ho jayegi|ho jaega|ho jaegi|हो जाएगा|हो जाएगी|हो जायेगा|हो जायेगी", "FUTURE"],
  ["about to finish|going to finish|about to run out|almost finished|almost over|nearly finished|nearly over", "LOW"],
  ["nobody has bought|nobody bought|koi nahi khareedta|koi nahi khareed raha|koi nahi kharid raha|कोई नहीं खरीद रहा|no one bought|no one has bought|koi nahi leta|koi nahi le raha|koi nahi kharidta|कोई नहीं लेता|कोई नहीं ले रहा|कोई नहीं खरीदता", "DEAD"],
  ["cold drink|cold drinks|soft drink|soft drinks|कोल्ड ड्रिंक|कोल्ड ड्रिंक्स", "colddrink"],
  ["how many days|how long|kitne din|kab tak|कितने दिन|कब तक|কত দিন|কতদিন", "HOWLONG"],
  ["so far|till now|until now|up to now|ab tak|abhi tak|अब तक|अभी तक|এখন পর্যন্ত|এখনও পর্যন্ত", "SOFAR"],
  ["day before yesterday", "PARSO_PAST"], ["day after tomorrow", "PARSO_NEXT"],
  ["maal aaya|maal aya|stock aaya|goods received|stock received|माल आया|মাল এসেছে|माल मिला", "GOODSIN"],
  ["money received|paisa aaya|paise aaye|पैसा आया|पैसे आए|টাকা এসেছে", "COLLECT"],
  ["date nikal|date nikalne|date khatam|tareekh nikal|डेट निकल|तारीख निकल|expiry date|best before|মেয়াদ শেষ", "EXPIRY"],
  ["aane wale|aane wala|aane wali|आने वाले|आने वाला", "NEXT"],
  ["phone pe|google pay|g pay", "UPI"], ["gross profit|net profit", "PROFIT"], ["best selling|best seller|best sellers|bestseller|bestsellers|top selling", "BEST"],
  ["order placed|already ordered", ""], ["ho rahi|ho raha|ho rahe|हो रही|हो रहा", ""], ["ho sakti|ho sakta|ho sakte|हो सकती|हो सकता", "FUTURE"], ["double roti", "double roti"],
].flatMap(([list, tag]) => list.split("|").map((p) => [clean(p).split(" "), tag])).sort((a, b) => b[0].length - a[0].length);

export const NUMBERS = new Map();
const num = (n, words) => words.split(" ").forEach((w) => NUMBERS.set(clean(w), n));
`one ek एक|two do_ दो|three teen तीन|four chaar char चार|five paanch panch पांच पाँच|six chhe che छह छः|seven saat सात|eight aath आठ|nine nau नौ|ten das दस|eleven gyarah ग्यारह|twelve barah बारह|thirteen terah तेरह|fourteen chaudah चौदह|fifteen pandrah pandra पंद्रह पन्द्रह|sixteen solah सोलह|seventeen satrah सत्रह|eighteen atharah अठारह|nineteen unnis उन्नीस|twenty bees बीस`.split("|").forEach((l, i) => num(i + 1, l));
num(21, "ikkis इक्कीस"); num(25, "pachees pachis पच्चीस"); num(28, "atthais अट्ठाईस"); num(30, "thirty tees तीस"); num(31, "ikattis इकतीस"); num(40, "forty chalis चालीस"); num(50, "fifty pachas पचास"); num(60, "sixty saath_ साठ"); num(70, "seventy sattar सत्तर"); num(90, "ninety nabbe नब्बे"); num(100, "hundred sau सौ");
export const MONTHS = new Map();
"january jan जनवरी|february feb फरवरी|march mar मार्च|april apr अप्रैल|may मई|june jun जून|july jul जुलाई|august aug अगस्त|september sep sept सितंबर सितम्बर|october oct अक्टूबर अक्तूबर|november nov नवंबर नवम्बर|december dec दिसंबर दिसम्बर".split("|").forEach((l, i) => l.split(" ").forEach((w) => MONTHS.set(clean(w), i + 1)));
export const WEEKDAYS = new Map();
"monday mon somvar somwar सोमवार|tuesday tue mangalvar mangalwar मंगलवार|wednesday wed budhvar budhwar बुधवार|thursday thu guruvar guruwar गुरुवार|friday fri shukravar shukrawar शुक्रवार|saturday sat shanivar shaniwar शनिवार|sunday ravivar raviwar itwar रविवार इतवार".split("|").forEach((l, i) => l.split(" ").forEach((w) => WEEKDAYS.set(clean(w), i)));
export const GROUPS = new Map();
for (const [cat, words] of Object.entries({ biscuit: "biscuit biscuits biskut biskit bisket cookies बिस्कुट बिस्किट বিস্কুট", "cold drink": "colddrink colddrinks drinks softdrink कोल्डड्रिंक", snack: "snack snacks namkeen namkin chips नमकीन स्नैक्स চিপস", noodles: "noodles noodle नूडल्स", grocery: "grocery kirana_ राशन ration", dairy: "dairy डेयरी" })) words.split(" ").forEach((w) => GROUPS.set(clean(w), cat));

/** One spelling for the many ways the same word is written or typed. */
export function clean(text) {
  return String(text).normalize("NFD").replace(/[\u093c\u09bc]/g, "").normalize("NFC").toLowerCase().replace(/ँ/g, "ं").replace(/[०-९]/g, (c) => c.charCodeAt(0) - 0x966).replace(/[০-৯]/g, (c) => c.charCodeAt(0) - 0x9e6)
    .replace(/[\u200b-\u200f\u2060\ufeff]/g, "").replace(/([a-z])[’'`´]ll\b/g, "$1 will").replace(/[’'`´]/g, "").replace(/(\d)[,](?=\d{2,3}\b)/g, "$1").replace(/₹/g, " rupees ").replace(/(\d)(?=[a-z\u0900-\u097f])/g, "$1 ").replace(/([a-z\u0900-\u097f])(?=\d)/g, "$1 ")
    .replace(/[^\p{L}\p{M}\p{N}./-]+/gu, " ").replace(/(?<!\d)[./-]|[./-](?!\d)/g, " ").replace(/\s+/g, " ").trim();
}
/** Typing distance; two swapped letters count as one slip. */
export function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let two = [], one = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(one[j] + 1, row[j - 1] + 1, one[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], two[j - 2] + 1);
    }
    two = one; one = row;
  }
  return one[b.length];
}
export const slips = (w) => (w.length < 4 ? 0 : w.length < 7 ? 1 : 2);
/** The same word spelt the way it sounds: aisi/esi, हमे/हमें, kitney/kitne. Consonants must agree. */
export const loose = (w) => (/[a-z]/.test(w) ? w.replace(/aa/g, "a").replace(/ee/g, "i").replace(/oo/g, "u").replace(/ai/g, "e").replace(/ey$/, "e").replace(/ph/g, "f").replace(/w/g, "v").replace(/z/g, "j") : w.replace(/[ंँ]/g, "").replace(/ी/g, "ि").replace(/ू/g, "ु").replace(/ै/g, "े"));
export const LOOSE = new Map();
// Short words are left out ("good" and gud, "tell" and tel are not the same thing), and so are the words that change the books.
for (const [w, tag] of LEXICON) { const k = loose(w); if (k.length < (/[a-z]/.test(w) ? 4 : 3) || tag === "WRITE") continue; const had = LOOSE.get(k); if (!had) LOOSE.set(k, [w, tag]); else if (had[1] !== tag) LOOSE.set(k, [null]); }

/** Everyday goods. When a shop does not keep one, Tara says so instead of bending the word into another one (maida is not faida). */
export const GOODS = new Set("maida butter battery batteries besan suji sooji rava poha daliya jeera haldi mirch mirchi dhania masala garam hing elaichi laung kaju badam kishmish akhrot rajma chana chole moong urad masoor arhar matar aloo pyaz tamatar sabzi paneer ghee makhan cheese ketchup sauce jam honey shahad vinegar achar papad sevai pasta macaroni oats cornflakes cake rusk toast candy toffee chocolate gum juice pani water soda lassi chaach coffee sprite fanta pepsi limca maaza frooti slice mirinda kurkure bingo pringles uncle bourbon kitkat cadbury perk munch horlicks boost complan bournvita dettol lifebuoy dove pears hamam cinthol santoor vim rin tide nirma ariel wheel ghadi harpic lizol colin phenyl comfort sunsilk clinic dabur vatika parachute ponds vaseline fair closeup pepsodent sensodyne brush razor blade gillette vicks eno crocin balm odomos goodknight mortein allout fevicol pen pencil rubber notebook copy matchbox machis agarbatti dhoop candle diya mombatti bulb bidi cigarette paan supari gutka tobacco diaper pad sanitary tissue मैदा बेसन सूजी घी मक्खन पनीर हल्दी मिर्च जीरा माचिस अगरबत्ती पेप्सी कॉफी शहद अचार पापड़ मोमबत्ती".split(" ").map(clean));
