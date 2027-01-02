import { readFileSync } from 'node:fs';

// What people type into search in their own language, and the English word search knows it by.
// Each row is the English word, then the words for it in the order of CODES, commas between.
// No accents needed: search takes them off both sides. "swim" only ever finds beaches with
// lifeguards, so anything about swimming goes there, never to "beach".
// Traditional Chinese: the Simplified column, in the characters hant.mjs wrote to find-hant.json.
const HANT = JSON.parse(readFileSync(new URL('./find-hant.json', import.meta.url), 'utf8'));
export const CODES = ['de', 'fr', 'it', 'es', 'pt', 'nl', 'sv', 'da', 'ja', 'ko', 'zh-Hans', 'nb', 'id', 'fi', 'pl', 'cs'];
/** Words people in Taiwan and Hong Kong type that the Simplified column has no twin for. */
const HANT_ALSO = {
  咖啡廳: 'coffee', 飯店: 'stay', 旅館: 'stay', 腳踏車: 'bike', 單車: 'bike', 瑜珈: 'yoga', 賞鯨: 'whales', 公車: 'bus',
  景點: 'lookout', 登山: 'walk', 行山: 'walk', 立槳: 'kayak', 沖浪: 'surf', 夜市: 'market', 煙火: 'fireworks', 戲院: 'cinema',
  義式料理: 'italian', 游水: 'swim', 狗狗: 'dogs', 寵物友善: 'dogs', 下午茶: 'coffee',
};
export const ROWS = `
coffee|kaffee,cafe,kaffeehaus|cafe,cafes|caffe,caffetteria,cappuccino|cafe,cafeteria|cafe,cafeteria|koffie|kaffe,fika,kafe|kaffe,cafe|コーヒー,カフェ,珈琲,喫茶|커피,카페|咖啡,咖啡馆,咖啡店|kaffe,kafe|kopi,kafe,cafe,kedai kopi|kahvi,kahvila|kawa,kawiarnia|kava,kavarna
beer|bier,brauerei,kneipe|biere,brasserie artisanale,pub|birra,birrificio,pub|cerveza,cerveceria,pub|cerveja,cervejaria,pub|bier,brouwerij,kroeg|ol,bryggeri,pub|ol,bryggeri,pub|ビール,醸造所,パブ|맥주,양조장,펍|啤酒,酿酒厂,酒馆|ol,øl,bryggeri,pub|bir,tempat bir,pub|olut,panimo,pubi|piwo,browar,pub|pivo,pivovar,hospoda
cocktails|cocktail,cocktails|cocktail,cocktails|cocktail|coctel,cocteles|coquetel,drinques|cocktail,cocktails|cocktail,drinkar|cocktail,cocktails|カクテル|칵테일|鸡尾酒|cocktail,cocktails,drinker|koktail,cocktail,minuman|cocktail,cocktailit,drinkki|koktajl,koktajle,drink,drinki|koktejl,koktejly,drink
wine|wein,weinbar|vin,bar a vin|vino,enoteca|vino|vinho|wijn,wijnbar|vin,vinbar|vin,vinbar|ワイン|와인|葡萄酒,红酒|vin,vinbar|wine,anggur|viini,viinibaari|wino,winiarnia|vino,vinarna
bar|bar,drink,trinken,getranke|bar,boire un verre,boire|bar,bere,drink|bar,copas,beber,bebidas|bar,beber,bebidas|bar,drinken,borrel|bar,dricka,drink|bar,drikke,drinks|バー,お酒,飲み|바,술집,술|酒吧,喝酒|bar,drikke,drink|bar,minum|baari,juoma|bar,drink|bar,drink
breakfast|fruhstuck,brunch|petit dejeuner,brunch|colazione,brunch|desayuno,brunch|cafe da manha,pequeno almoco,brunch|ontbijt,brunch|frukost,brunch|morgenmad,brunch|朝食,朝ごはん,モーニング,ブランチ|아침,아침 식사,브런치,조식|早餐,早午餐|frokost,brunsj|sarapan,brunch|aamiainen,aamupala,brunssi|sniadanie,śniadanie,brunch|snidane,brunch
lunch|mittagessen,mittag|dejeuner|pranzo|almuerzo,comida|almoco|lunch,middageten|lunch|frokost|ランチ,昼食,昼ごはん|점심,점심 식사|午餐,午饭|lunsj|makan siang|lounas|lunch,obiad|obed
dinner|abendessen|diner|cena|cena,cenar|jantar|diner,avondeten|middag|aftensmad,middag|ディナー,夕食,晩ごはん|저녁,저녁 식사|晚餐,晚饭|middag|makan malam|illallinen,paivallinen|kolacja|vecere
restaurant|restaurant,essen,essen gehen|restaurant,manger,resto|ristorante,mangiare,ristoranti|restaurante,comer,restaurantes|restaurante,comer,restaurantes|restaurant,eten,uit eten|restaurang,mat,ata|restaurant,spise,mad|レストラン,食事,ごはん|식당,레스토랑,맛집,음식|餐厅,餐馆,美食,吃饭|restaurant,spise,mat|restoran,rumah makan,makan,makanan|ravintola,ruoka,syoda|restauracja,restauracje,jedzenie|restaurace,jidlo
pizza|pizza|pizza|pizza,pizzeria|pizza|pizza|pizza|pizza|pizza|ピザ|피자|披萨,比萨|pizza|pizza|pizza,pitsa|pizza|pizza
gelato|eis,eisdiele|glace,glaces,glacier|gelato,gelateria|helado,heladeria,helados|sorvete,gelado|ijs,ijssalon|glass,glasskiosk|is,isbutik|ジェラート,アイス,アイスクリーム|아이스크림,젤라토|冰淇淋,雪糕|is,isbar,iskrem|es krim,gelato|jaatelo,gelato|lody,lodziarnia|zmrzlina,gelato
sushi|sushi,japanisch|sushi,japonais|sushi,giapponese|sushi,japones|sushi,japones|sushi,japans|sushi,japansk|sushi,japansk|寿司,すし,和食|스시,초밥,일식|寿司,日本料理,日料|sushi,japansk|sushi,jepang|sushi,japanilainen|sushi,japonska|sushi,japonska
asian|asiatisch,thai|asiatique,thai|asiatico,tailandese|asiatica,tailandes|asiatica,tailandesa|aziatisch,thais|asiatiskt,thai|asiatisk,thai|アジア料理,アジア|아시안,태국 음식|亚洲菜,泰国菜|asiatisk,thai|asia,thai|aasialainen,thai|azjatycka,tajska|asijska,thajska
italian|italienisch,italiener|italien|italiano|italiano|italiano|italiaans|italienskt|italiensk|イタリアン,イタリア料理|이탈리안,파스타|意大利菜,意大利|italiensk|italia|italialainen|wloska,włoska|italska
seafood|fisch,meeresfruchte,fish and chips|poisson,fruits de mer|pesce,frutti di mare|pescado,marisco,mariscos|peixe,frutos do mar,marisco|vis,zeevruchten|fisk,skaldjur|fisk,skaldyr|シーフード,魚,海鮮|해산물,생선|海鲜,鱼|fisk,sjomat,sjømat|makanan laut,hidangan laut,ikan|kala,merenelavat,ayriaiset|owoce morza,ryba,ryby|morske plody,ryba,ryby
burger|burger,hamburger|burger,hamburger|hamburger,panino|hamburguesa|hamburguer|hamburger|hamburgare|burger|ハンバーガー,バーガー|햄버거,버거|汉堡|burger,hamburger|burger,hamburger|burgeri,hampurilainen|burger,hamburger|burger,hamburger
cheap|gunstig,billig|pas cher,bon marche|economico,a buon mercato|barato,economico|barato|goedkoop|billigt,billig|billig,billigt|安い,格安|저렴한,싼|便宜|billig,rimelig|murah|halpa,edullinen|tanio,tanie|levne,levna
fancy|schick,edel,romantisch|chic,romantique|elegante,romantico|elegante,romantico|chique,romantico|chic,romantisch|fint,romantisk|fin,romantisk|高級,ロマンチック,おしゃれ|고급,로맨틱|高档,浪漫|fin,fint,romantisk|mewah,romantis|hieno,romanttinen|elegancka,romantyczna|elegantni,romanticka
swim|schwimmen,baden,baden gehen|nager,baignade,se baigner|nuotare,bagno,fare il bagno|nadar,banarse,bano|nadar,banho,mergulho|zwemmen|simma,bada,bad|svomme,bade|泳ぐ,水泳,海水浴|수영|游泳|svomme,svømme,bade|berenang,renang|uida,uinti,uimaan|plywac,pływać,plywanie,pływanie,kapiel|plavat,plavani,koupani,koupat
beach|strand,strande|plage,plages|spiaggia,spiagge,mare|playa,playas|praia,praias|strand,stranden|strand,strander|strand,strande|ビーチ,海,海岸|해변,바다,비치|海滩,沙滩,海边|strand,strender|pantai|ranta,rannat,hiekkaranta|plaza,plaże,plaze|plaz,plaze
surf|surfen,surfschule,surfkurs,wellen|surfer,surf,vagues,ecole de surf|surf,surfare,onde|surf,surfear,olas|surfar,surfe,ondas|surfen,surfles,golven|surfa,surfing,vagor|surfe,surfing,bolger|サーフィン,サーフ,波|서핑,파도|冲浪|surfe,surfing,bolger,bølger|selancar,berselancar|surffaus,surffata,lainelautailu|surfing,surfowanie|surf,surfovani
walk|wandern,wanderung,spaziergang,spazieren|randonnee,marche,balade,promenade|passeggiata,escursione,camminata,trekking|senderismo,caminata,paseo,caminar|caminhada,trilha,passeio a pe|wandelen,wandeling|vandra,vandring,promenad|vandre,vandring,gatur|ハイキング,散歩,ウォーキング,散策|산책,하이킹,트레킹|徒步,散步,步道|tur,turer,ga tur,fottur,vandring|jalan kaki,jalur,hiking,mendaki|kavely,vaellus,polku,patikointi|spacer,szlak,wędrówka,trekking|prochazka,turistika,stezka,tura
lookout|aussicht,aussichtspunkt|point de vue,panorama,vue|belvedere,panorama,vista|mirador,vistas|mirante,miradouro,vista|uitzicht,uitkijkpunt|utsikt,utsiktsplats|udsigt,udsigtspunkt|展望台,景色,眺め|전망대,전망,경치|观景台,景色|utsikt,utsiktspunkt|titik pandang,pemandangan|nakoalapaikka,nakoala,maisema|punkt widokowy,widok|vyhlidka,vyhled
kayak|kajak,kanu,paddeln,sup,stand up paddle|kayak,canoe,pagaie|kayak,canoa|kayak,canoa,remo|caiaque,canoa|kajak,kano,peddelen|kajak,kanot,paddla|kajak,kano,padle|カヤック,カヌー,サップ|카약,카누,패들보드|皮划艇,独木舟,桨板|kajakk,kano,padle,padling|kayak,kano,dayung|kajakki,melonta,kanootti,sup|kajak,kajaki,sup|kajak,kajaky,kanoe,paddleboard
boat|boot,bootstour,bootsfahrt,schiff,bootsverleih|bateau,croisiere|barca,crociera,gita in barca|barco,crucero|barco,cruzeiro|boot,boottocht,bootverhuur|bat,battur|bad,badtur,sejltur|ボート,船,クルーズ|보트,배,크루즈|船,游船,租船|bat,battur|perahu,kapal|vene,veneily|lodz,łódź,lodka,łódka,rejs|lod,lodka,plavba
tour|tour,ausflug,touren,ausfluge|excursion,visite,visites|tour,gita,escursioni|excursion,excursiones,visita guiada|passeio,excursao,tour|tour,excursie,uitstapje|tur,utflykt,rundtur|tur,udflugt|ツアー,観光|투어,관광|游览,一日游,旅游团|guidet tur,utflukt,omvisning|tur,wisata|retki,opastettu,kiertoajelu|wycieczka,wycieczki,zwiedzanie|vylet,vylety,prohlidka
ferry|fahre|ferry,bac|traghetto|ferry,transbordador|balsa,ferry|veerboot,veer,pont|farja|faerge,færge|フェリー,渡し船|페리,여객선|渡轮|ferge,ferje|feri,kapal feri|lautta|prom|privoz,trajekt
fishing|angeln,fischen|peche|pesca,pescare|pesca,pescar|pesca,pescar|vissen|fiska,fiske|fiskeri,fiske|釣り|낚시|钓鱼|fiske,fisketur|memancing,mancing|kalastus|wędkowanie,wedkowanie,ryby lowic|rybareni
market|markt,wochenmarkt,markte|marche,marches|mercato,mercati,mercatino|mercado,mercadillo,mercados|feira,mercado|markt,markten|marknad|marked,markeder|マーケット,市場,朝市|시장,마켓|市场,集市|marked,markeder|pasar|tori,markkinat|targ,bazar|trh,trhy
kids|kinder,familie,spielplatz,kind|enfants,famille,aire de jeux|bambini,famiglia,parco giochi|ninos,familia,parque infantil|criancas,familia,parquinho|kinderen,gezin,speeltuin|barn,familj,lekplats|born,børn,familie,legeplads|子供,子ども,家族,公園,遊び場|아이,가족,놀이터,아이와|儿童,孩子,亲子,家庭,游乐场|barn,familie,lekeplass|anak,anak anak,keluarga,taman bermain|lapset,perhe,leikkipuisto|dzieci,rodzina,plac zabaw|deti,rodina,hriste
wheelchair|rollstuhl,barrierefrei,kinderwagen|fauteuil roulant,accessible,poussette|sedia a rotelle,accessibile,passeggino|silla de ruedas,accesible,carrito|cadeira de rodas,acessivel,carrinho|rolstoel,toegankelijk,kinderwagen|rullstol,barnvagn|korestol,kørestol,barnevogn|車椅子,ベビーカー,バリアフリー|휠체어,유모차|轮椅,无障碍,婴儿车|rullestol,barnevogn|kursi roda,difabel|pyoratuoli,esteeton|wozek inwalidzki,wózek inwalidzki,wozek|vozik,vozickar,bezbarierovy
yoga|yoga|yoga|yoga|yoga|ioga,yoga|yoga|yoga|yoga|ヨガ|요가|瑜伽|yoga|yoga|jooga|joga|joga
pool|pool,schwimmbad,freibad|piscine|piscina|piscina|piscina|zwembad|simhall,pool|svommehal,pool|プール|수영장|泳池,游泳池|svommehall,svømmehall,basseng|kolam renang,kolam|uima allas,uimahalli,allas|basen|bazen
running|laufen,joggen|courir,course a pied|correre,corsa|correr|correr,corrida|hardlopen,rennen|springa,lopning|lobe,løbe|ランニング|달리기,러닝|跑步|lope,løpe,jogge,løp|lari,joging|juoksu,lenkki|bieganie,bieg|beh,behani
workshop|workshop,kurs|atelier,cours|corso,laboratorio|taller,curso|oficina,curso|workshop,cursus|workshop,kurs|workshop,kursus|ワークショップ,教室|워크숍,수업|工作坊,课程|workshop,kurs|lokakarya,kursus,kelas|tyopaja,kurssi|warsztaty,kurs|dilna,kurz,workshop
dogs|hund,hunde,hundefreundlich,hundestrand|chien,chiens|cane,cani|perro,perros|cachorro,cao,caes,cachorros|hond,honden|hund,hundar|hund,hunde|犬,ペット,ドッグ|강아지,개,반려견|狗,宠物|hund,hunder|anjing|koira,koirat|pies,psy|pes,psi
adventure|abenteuer|aventure,sensations|avventura|aventura|aventura|avontuur|aventyr|eventyr|アドベンチャー,冒険|모험,액티비티|冒险,探险|eventyr|petualangan|seikkailu|przygoda|dobrodruzstvi
bike|fahrrad,rad,radfahren,fahrradverleih,mountainbike|velo,location de velo,vtt|bici,bicicletta,noleggio bici|bici,bicicleta,alquiler de bicicletas|bicicleta,bike|fiets,fietsen,fietsverhuur|cykel,cykla|cykel,cykle|自転車,サイクリング|자전거|自行车,骑车|sykkel,sykle,sykkelutleie|sepeda,bersepeda|pyora,pyoraily|rower,rowery|kolo,cyklistika
golf|golf|golf|golf|golf|golfe|golf|golf|golf|ゴルフ|골프|高尔夫|golf|golf|golf|golf|golf
waterfall|wasserfall,wasserfalle|cascade,cascades|cascata,cascate|cascada,cascadas|cachoeira,cascata|waterval,watervallen|vattenfall|vandfald|滝|폭포|瀑布|foss,fosser|air terjun|vesiputous|wodospad|vodopad
spa|spa,massage,wellness,sauna|spa,massage,bien etre|spa,massaggio,benessere|spa,masaje,bienestar|spa,massagem|spa,massage,wellness,sauna|spa,massage|spa,massage,wellness|スパ,マッサージ|스파,마사지|水疗,按摩|spa,massasje,velvaere,velvære|spa,pijat|kylpyla,hieronta|spa,masaz|lazne,masaz,wellness
rain|regen,regentag,schlechtes wetter,drinnen|pluie,jour de pluie|pioggia,piove|lluvia,dia de lluvia|chuva,dia de chuva|regen,regendag,binnen|regn,regnig dag|regn,regnvejr|雨,雨の日|비,비 오는 날,실내|下雨,雨天,室内|regn,regnvaer,regnvær|hujan,hari hujan|sade,sadepaiva|deszcz,deszczowy dzien|dest,destivy den
sunset|sonnenuntergang|coucher de soleil|tramonto|atardecer,puesta de sol|por do sol|zonsondergang|solnedgang|solnedgang|夕日,サンセット,夕焼け|일몰,노을,석양|日落,夕阳|solnedgang|matahari terbenam,senja|auringonlasku|zachod slonca,zachód słońca,zachod|zapad slunce,zapad
sunrise|sonnenaufgang|lever du soleil|alba|amanecer|nascer do sol|zonsopgang|soluppgang|solopgang|日の出,朝日|일출|日出|soloppgang|matahari terbit|auringonnousu|wschod slonca,wschód słońca,wschod|vychod slunce,vychod
live music|livemusik,musik,konzert,konzerte,band|musique,concert,concerts,musique live|musica,concerto,musica dal vivo|musica,concierto,musica en vivo,conciertos|musica,show,musica ao vivo|livemuziek,muziek,concert|livemusik,musik,konsert|livemusik,musik,koncert|ライブ,音楽,ライブ音楽|라이브,음악,공연,라이브 음악|现场音乐,音乐,演出|livemusikk,musikk,konsert,konserter|musik live,musik,konser|elava musiikki,musiikki,keikka,konsertti|muzyka na zywo,muzyka na żywo,koncert,muzyka|ziva hudba,hudba,koncert
trivia|quiz|quiz|quiz|trivia,concurso|quiz|quiz,pubquiz|quiz|quiz|クイズ|퀴즈|问答|quiz|kuis|tietovisa,visailu|quiz|kviz
nightlife|nachtleben,party,club,tanzen|vie nocturne,boite,danser,fete|vita notturna,discoteca,ballare|vida nocturna,discoteca,bailar,fiesta|vida noturna,balada,dancar,festa|nachtleven,uitgaan,dansen|nattliv,klubb,dansa|natteliv,klub,danse|ナイトライフ,クラブ,夜遊び|나이트라이프,클럽,밤문화|夜生活,夜店|uteliv,klubb,danse,nattklubb|kehidupan malam,malam,klub|yoelama,yokerho|zycie nocne,życie nocne,klub nocny|nocni zivot,klub
stay|hotel,unterkunft,ubernachten|hotel,hebergement,logement|hotel,alloggio,dormire|hotel,alojamiento,dormir|hotel,hospedagem,pousada|hotel,accommodatie,overnachten|hotell,boende|hotel,overnatning|ホテル,宿,宿泊|호텔,숙소,숙박|酒店,住宿|hotell,overnatting|menginap,penginapan,hotel|majoitus,hotelli,yopya|nocleg,noclegi,hotel|ubytovani,hotel,nocleh
hostel|hostel,jugendherberge,backpacker|auberge de jeunesse,hostel|ostello|albergue,hostal,hostel|albergue,hostel|hostel,backpacker|vandrarhem|vandrerhjem,hostel|ホステル,バックパッカー|호스텔,백패커|青旅,青年旅舍,背包客|vandrerhjem,hostell|hostel|hostelli|hostel|hostel
whales|wale,wal,walbeobachtung|baleine,baleines|balena,balene|ballena,ballenas|baleia,baleias|walvis,walvissen|val,valar,valsafari|hval,hvaler|クジラ,ホエールウォッチング|고래,고래 관찰|鲸鱼,观鲸|hval,hvaler,hvalsafari|paus|valas,valaat|wieloryby,wieloryb|velryby,velryba
vegan|vegan,vegetarisch|vegan,vegetarien|vegano,vegetariano|vegano,vegetariano|vegano,vegetariano|vegan,vegetarisch|vegan,vegetariskt|vegan,vegansk,vegetarisk|ビーガン,ベジタリアン|비건,채식|素食|vegansk,vegetarisk|vegan,vegetarian|vegaani,kasvis|weganskie,wegetarianskie|veganske,vegetarianske
wildlife|tiere,koala,koalas,delfine,zoo|animaux,koala,koalas,dauphins,zoo|animali,koala,delfini,zoo|animales,koala,koalas,delfines,zoo|animais,coala,coalas,golfinhos,zoologico|dieren,koala,dolfijnen,dierentuin|djur,koala,delfiner,djurpark|dyr,koala,delfiner,zoo|動物,コアラ,イルカ,動物園|동물,코알라,돌고래,동물원|动物,考拉,海豚,动物园|dyr,koala,delfiner,dyrepark,dyreliv|satwa liar,hewan,koala|villielaimet,elaimet,koala|dzikie zwierzeta,zwierzeta,koala|divoka zvirata,zvirata,koala
art|kunst,galerie,museum|art,galerie,musee|arte,galleria,museo|arte,galeria,museo|arte,galeria,museu|kunst,galerie,museum|konst,galleri,museum|kunst,galleri,museum|アート,美術館,ギャラリー,博物館|미술관,예술,갤러리,박물관|艺术,美术馆,画廊,博物馆|kunst,galleri,museum|seni,galeri,museum|taide,galleria,museo|sztuka,galeria,muzeum|umeni,galerie,muzeum
cinema|kino,film|cinema,film|cinema,film|cine,pelicula|cinema,filme|bioscoop,film|bio,film|biograf,film|映画,映画館|영화,영화관|电影,电影院|kino,film|bioskop,film|elokuvateatteri,elokuva,leffa|kino,film|kino,film
theatre|theater|theatre,spectacle|teatro|teatro|teatro|theater|teater|teater|劇場,演劇|극장,연극|剧院,戏剧|teater|teater|teatteri|teatr|divadlo
picnic|picknick,grillen,grillplatz|pique nique,barbecue|picnic,barbecue|picnic,barbacoa|piquenique,churrasco|picknick,barbecue|picknick,grill|picnic,grill|ピクニック,バーベキュー|피크닉,소풍,바비큐|野餐,烧烤|piknik,grill,grille|piknik|piknik,eväsretki|piknik|piknik
water view|blick aufs wasser,meerblick|vue sur l eau,vue mer|vista mare,vista acqua|vistas al mar,vista al mar|vista para o mar,vista mar|uitzicht op het water,zeezicht|havsutsikt,sjoutsikt|havudsigt,udsigt over vandet|水辺,オーシャンビュー,海が見える|오션뷰,바다 전망|海景,水景|havutsikt,sjoutsikt,sjøutsikt|pemandangan air,pemandangan laut|merinakoala,jokinakoala|widok na wode,widok na wodę|vyhled na vodu,vyhled na more
bookshop|buchladen,bucher|librairie,livres|libreria,libri|libreria,libros|livraria,livros|boekwinkel,boeken|bokhandel,bocker|boghandel,boger|本屋,書店|서점,책|书店|bokhandel,boker,bøker|toko buku|kirjakauppa|ksiegarnia|knihkupectvi
shop|einkaufen,shoppen,geschafte,laden|shopping,magasins,boutiques|shopping,negozi|compras,tiendas|compras,lojas|winkelen,winkels|shopping,butiker,handla|shopping,butikker|買い物,ショッピング,お土産|쇼핑,가게,기념품|购物,商店,纪念品|shopping,butikk,butikker,handle|belanja,toko|ostokset,kauppa|zakupy,sklep,sklepy|nakupy,obchod,obchody
parking|parken,parkplatz|parking,se garer,stationnement|parcheggio|aparcar,aparcamiento,estacionamiento,parking|estacionamento,estacionar|parkeren,parkeerplaats|parkering,parkera|parkering,parkere|駐車場,駐車,パーキング|주차,주차장|停车,停车场|parkering,parkere,parkeringsplass|parkir,tempat parkir|pysakointi,parkki,parkkipaikka|parking,parkowanie|parkovani,parkoviste
bus|bus|bus|autobus,bus|autobus,bus|onibus,autocarro|bus|buss|bus|バス|버스|公交,巴士|buss|bus,bis,halte|bussi,bussipysakki|autobus,przystanek|autobus,zastavka
fireworks|feuerwerk,silvester|feu d artifice|fuochi d artificio,capodanno|fuegos artificiales,nochevieja|fogos de artificio,reveillon|vuurwerk,oud en nieuw|fyrverkeri,nyar|fyrvaerkeri,fyrværkeri,nytar|花火,年越し|불꽃놀이|烟花,跨年|fyrverkeri,nyttar|kembang api|ilotulitus|fajerwerki|ohnostroj
national park|nationalpark|parc national|parco nazionale|parque nacional|parque nacional|nationaal park|nationalpark|nationalpark|国立公園|국립공원|国家公园|nasjonalpark|taman nasional|kansallispuisto|park narodowy|narodni park
river|fluss|riviere|fiume|rio|rio|rivier|flod,an|flod,aen|川|강|河|elv,elva|sungai|joki|rzeka|reka
lake|see|lac|lago|lago|lagoa,lago|meer|sjo|so,sø|湖|호수|湖|innsjo,innsjø|danau|jarvi|jezioro|jezero
`;

/** What goes in a pack: { "strand": "beach", ... }. */
export function findWords(code) {
  const at = CODES.indexOf(code === 'zh-Hant' ? 'zh-Hans' : code);
  if (at < 0) return undefined;
  const out = {};
  for (const row of ROWS.trim().split('\n')) {
    const [en, ...langs] = row.split('|');
    if (langs.length !== CODES.length) throw new Error(`find.mjs: ${en} has ${langs.length} languages`);
    for (const word of langs[at].split(',')) out[HANT[word] && code === 'zh-Hant' ? HANT[word] : word] ??= en;
  }
  if (code === 'zh-Hant') for (const [word, en] of Object.entries(HANT_ALSO)) out[word] ??= en;
  return out;
}
