/**
 * Verified classic portrait URLs (Wikimedia Commons) and exact set of NBA IDs
 * for which cdn.nba.com returns HTTP 200 with a 4937-byte blank silhouette PNG.
 */
export const CDN_SILHOUETTE_NBA_IDS: ReadonlySet<string> = new Set(["2","22","44","84","90","96","109","121","137","140","145","177","180","187","213","215","234","243","244","246","270","271","295","296","349","361","369","381","412","436","467","469","703","714","717","727","788","892","896","899","913","935","965","1454","1536","1712","1729","1733","1740","1885","1888","1890","1904","1905","1952","2041","2202","2217","2229","2246","2404","2430","2443","2501","2554","2557","76011","76015","76105","76168","76238","76253","76342","76359","76373","76385","76414","76444","76489","76508","76524","76533","76542","76618","76620","76649","76673","76674","76709","76753","76821","76838","76843","76912","76988","77030","77087","77141","77166","77174","77177","77185","77333","77346","77373","77394","77411","77419","77431","77474","77525","77535","77550","77554","77558","77593","77626","77630","77685","77692","77819","77867","77886","77974","77987","78014","78122","78350","78440","101115","101126","101154","200750","201175","202361","181","278","76441","76497","76895","77043","77420","78387","76876","78532","77721","76392","76981","77487","76993","76296","78482","77384","333","291","76082","9","767","78055","77395","1622","77936","77353","77839","317","157","293","21","78045","77966","78238","200769","36","77019","78347","238","76130","77917","77133","76564","77149","78199","61","299","283","911","679","78149","78549","77152","78133","76272","78151","77328","76","73"]);

/**
 * NBA IDs whose cdn.nba.com "latest" headshot shows the person after their
 * playing career (coach / front-office / recent photo). For these we use the
 * playing-era Wikimedia portrait below, or the initials badge if there is none.
 */
export const CDN_NON_PLAYER_NBA_IDS: ReadonlySet<string> = new Set([
  "76003", // Kareem Abdul-Jabbar
  "959", // Steve Nash
  "1497", // Chauncey Billups
  "1891", // Jason Terry
  "2571", // Leandro Barbosa
  "722", // Corliss Williamson
  "757", // Damon Stoudamire
  "17", // Clyde Drexler
  "699", // Brent Barry
  "200755", // JJ Redick
  "202689", // Kemba Walker
  "201960", // DeMarre Carroll
  "201147", // Corey Brewer
  "76804", // George Gervin
  "1517", // Bobby Jackson (now an NBA assistant coach)
  "101123", // Gerald Green (now an NBA assistant coach)
]);

/**
 * Playing-era portraits only (photo taken while the player was active, or a
 * college/rookie photo for older legends). Players with no free playing-era
 * photo on Wikimedia Commons are intentionally absent and show the initials badge.
 */
/**
 * Classic-era NBA IDs added without a live cdn.nba.com check. About 80% of verified
 * pre-1990 IDs return the blank silhouette, so these are treated as unusable until
 * checked: they show a playing-era Wikimedia photo if we have one, else the initials badge.
 */
export const CDN_UNVERIFIED_CLASSIC_NBA_IDS: ReadonlySet<string> = new Set([
  // Corrected IDs (Dec 10: matched to NBA.com's player index) whose cdn.nba.com photo is not checked yet.
  "98", // Nick Anderson
  "175", // Alton Lister
  "247", // Joe Dumars
  "251", // Sean Elliott
  "288", // Armon Gilliam
  "328", // Rick Mahorn
  "339", // Tom Gugliotta
  "345", // Terry Porter
  "378", // Craig Ehlo
  "433", // Buck Williams
  "470", // Doc Rivers
  "760", // Jerome Kersey
  "765", // Hersey Hawkins
  "770", // Mark West
  "894", // Ricky Pierce
  "901", // Otis Thorpe
  "921", // Brad Daugherty
  "1008", // Johnny Dawkins
  "1453", // Walter Davis
  "1460", // James Worthy
  "1472", // Tom Chambers
  "76016", // Mark Aguirre
  "76017", // Danny Ainge
  "76107", // Dick Barnett
  "76162", // Henry Bibby
  "76233", // Bill Bradley
  "76247", // Randy Breuer
  "76344", // Don Carlson
  "76362", // Bill Cartwright
  "76421", // Doug Collins
  "76487", // Billy Cunningham
  "76500", // Bob Dandridge
  "76545", // Dave DeBusschere
  "76616", // Mike Dunleavy
  "76680", // Keith Erickson
  "76711", // Arnie Ferrin
  "76826", // Mike Gminski
  "76832", // Gail Goodrich
  "77034", // Craig Hodges
  "77093", // Darrall Imhoff
  "77167", // Vinnie Johnson
  "77188", // K.C. Jones
  "77193", // Bobby Jones
  "77196", // Sam Jones
  "77340", // Rudy LaRusso
  "77376", // Fat Lever
  "77409", // Jim Loscutoff
  "77429", // Ed Macauley
  "77480", // Slater Martin
  "77532", // George McGinnis
  "77533", // Jon McGlocklin
  "77551", // Jack McMahon
  "77691", // Calvin Natt
  "77820", // John Paxson
  "77879", // Paul Pressey
  "77986", // Cliff Robinson
  "78126", // Bill Sharman
  "78351", // Andrew Toney
  "78435", // Chet Walker
  "100263", // Bill Laimbeer
  "600003", // Bob Cousy
  "600006", // Earl Monroe
  "78003", // Guy Rodgers (added Dec 10, photo not checked yet)
  "77584", // Tom Meschery (added Dec 10, photo not checked yet)
  "76828", // Tom Gola (added Dec 10, photo not checked yet)
  "77693", // Willie Naulls (added Dec 10, photo not checked yet)
  "76070", // Al Attles (added Dec 10, photo not checked yet)
  "77023", // Wayne Hightower (added Dec 10, photo not checked yet)
  "77855", // Gary Phillips (added Dec 10, photo not checked yet)
  "76027", // Lucius Allen (added Dec 10, photo not checked yet)
  "76754", // Donnie Freeman (added Dec 10, photo not checked yet)
  "78460", // Cornell Warner (added Dec 10, photo not checked yet)
  "76734", // Don Ford (added Dec 10, photo not checked yet)
  "76330", // Corky Calhoun (added Dec 10, photo not checked yet)
  "77459", // Pete Maravich (added Dec 10, photo not checked yet)
  "78561", // Nate Williams (added Dec 10, photo not checked yet)
  "77528", // Jim McElroy (added Dec 10, photo not checked yet)
  "76413", // E.C. Coleman (added Dec 10, photo not checked yet)
  "77115", // Aaron James (added Dec 10, photo not checked yet)
  "77636", // Otto Moore (added Dec 10, photo not checked yet)
  "76222", // Freddie Boyd (added Dec 10, photo not checked yet)
  "76890", // Darrell Griffith (added Dec 10, photo not checked yet)
  "76874", // Rickey Green (added Dec 10, photo not checked yet)
  "78537", // Jeff Wilkins (added Dec 10, photo not checked yet)
  "7", // Danny Schayes (added Dec 10, photo not checked yet)
  "77873", // Ben Poquette (added Dec 10, photo not checked yet)
  "76948", // James Hardy (added Dec 10, photo not checked yet)
  "77715", // Carl Nicks (added Dec 10, photo not checked yet)
  "76046", // Ron Anderson (added Dec 10, photo not checked yet)
  "1593", // Charles Shackleford (added Dec 10, photo not checked yet)
  "76195", // Manute Bol (added Dec 10, photo not checked yet)
  "285", // Greg Grant (added Dec 10, photo not checked yet)
  "1088", // Chucky Atkins (added Dec 10, photo not checked yet)
  "2036", // Chris Mihm (added Dec 10, photo not checked yet)
  "1908", // Jumaine Jones (added Dec 10, photo not checked yet)
  "258", // Brian Grant (added Dec 10, photo not checked yet)
  "1887", // Wally Szczerbiak (added Dec 10, photo not checked yet)
  "1548", // Mark Blount (added Dec 10, photo not checked yet)
  "2239", // Trenton Hassell (added Dec 10, photo not checked yet)
  "2060", // Marko Jaric (added Dec 10, photo not checked yet)
]);

export const CLASSIC_HEADSHOT_URLS_BY_NAME: Record<string, string> = {
  "Gerald Henderson Sr.": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3f/Gerald_Henderson_Celtics.jpg/330px-Gerald_Henderson_Celtics.jpg",
  "Quinn Buckner": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/50/Quinn_Buckner.jpg/330px-Quinn_Buckner.jpg",
  "Jim Chones": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/66/Jim_Chones.jpg/330px-Jim_Chones.jpg",
  "Reggie Lewis": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d5/Reggie_Lewis_with_Northeastern_Huskies.jpg/330px-Reggie_Lewis_with_Northeastern_Huskies.jpg",
  "John Lucas": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b7/John_Lucas_II.jpg/330px-John_Lucas_II.jpg",
  "Rodney McCray": "https://upload.wikimedia.org/wikipedia/commons/4/46/Rodney_McCray_88-89.jpg",
  "Jim Petersen": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/99/Jim_Petersen_1988.JPG/330px-Jim_Petersen_1988.JPG",
  "Cazzie Russell": "https://upload.wikimedia.org/wikipedia/commons/5/5d/Cazzie_Russell_MVP_%28cropped%29.png",
  "Dave Stallworth": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/46/Dave_Stallworth_1971.JPG/330px-Dave_Stallworth_1971.JPG",
  "Shannon Brown": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6d/Shannon_Brown_Naval_Medical_Center.jpg/330px-Shannon_Brown_Naval_Medical_Center.jpg",
  "Tom Tolbert": "https://upload.wikimedia.org/wikipedia/commons/1/14/Tom_Tolbert_-_Arizona_Wildcats.jpg",
  "Phil Smith": "https://upload.wikimedia.org/wikipedia/commons/2/26/Phil_Smith_1975.jpg",
  "Gus Williams": "https://upload.wikimedia.org/wikipedia/commons/2/20/Gus_Williams_1981.JPG",
  "Lonnie Shelton": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/05/Lonnie_Shelton.jpg/330px-Lonnie_Shelton.jpg",
  "Paul Silas": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e0/Paul_Silas_1977_press_photo_by_Seattle_SuperSonics.jpg/330px-Paul_Silas_1977_press_photo_by_Seattle_SuperSonics.jpg",
  "Tom LaGarde": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e7/Tom_LaGarde.jpeg/330px-Tom_LaGarde.jpeg",
  "Jamaal Wilkes": "https://upload.wikimedia.org/wikipedia/commons/5/5f/Jamaal_Wilkes_cropped.JPG",
  "Al Harrington": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/12/Al_Harrington_Nuggets.jpg/330px-Al_Harrington_Nuggets.jpg",
  "Alonzo Mourning": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b7/Alonzo_Mourning.jpg/330px-Alonzo_Mourning.jpg",
  "Andray Blatche": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/31/Andray_Blatche_Nets.jpg/330px-Andray_Blatche_Nets.jpg",
  "Andrei Kirilenko": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/73/Kirilenko_%28cropped%29.jpg/330px-Kirilenko_%28cropped%29.jpg",
  "Andrew Bynum": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e6/Andrew_Bynum_Mar-2012.jpg/330px-Andrew_Bynum_Mar-2012.jpg",
  "Andrew Toney": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/17/AndrewToney1.png/330px-AndrewToney1.png",
  "Antawn Jamison": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/33/Antawn_Jamison_Wizards_2006-07.jpg/330px-Antawn_Jamison_Wizards_2006-07.jpg",
  "Armon Gilliam": "https://upload.wikimedia.org/wikipedia/commons/f/fa/Armon_Gilliam_-_Phoenix_Suns.jpg",
  "Arnie Ferrin": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3d/Arnie_Ferrin.jpg/330px-Arnie_Ferrin.jpg",
  "Arvydas Sabonis": "https://upload.wikimedia.org/wikipedia/commons/3/38/Arvydas_Sabonis.jpg",
  "Bill Bradley": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2e/1965%E2%80%9366_Simmenthal_Milano_-_Bill_Bradley.jpg/330px-1965%E2%80%9366_Simmenthal_Milano_-_Bill_Bradley.jpg",
  "Bill Cartwright": "https://upload.wikimedia.org/wikipedia/commons/e/e8/Bill_Cartwright_-_Chicago_Bulls%2C_March_28%2C_1991_%28cropped%29.jpg",
  "Bill Russell": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d3/Bill_russell_dribbling_%28cropped%29.jpg/330px-Bill_russell_dribbling_%28cropped%29.jpg",
  "Bill Sharman": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f5/SharmanatUSCjpeg.jpeg/330px-SharmanatUSCjpeg.jpeg",
  "Bill Walton": "https://upload.wikimedia.org/wikipedia/commons/d/db/Walton_Lipofsky_%281_of_1%29.JPG",
  "Billy Cunningham": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d3/Billy_Cunningham_65-72.JPG/330px-Billy_Cunningham_65-72.JPG",
  "Bob Cousy": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c5/Bob_Cousy_%281%29.jpeg/330px-Bob_Cousy_%281%29.jpeg",
  "Bob Gross": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/70/Bob_Gross.jpg/330px-Bob_Gross.jpg",
  "Bob Pettit": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/88/Bob_Pettit_1961.jpeg/330px-Bob_Pettit_1961.jpeg",
  "Bobby Jones": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bd/BobbyJones2.jpg/330px-BobbyJones2.jpg",
  "Brandon Roy": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/49/Brandon_Roy_pregame_%28cropped%29.jpg/330px-Brandon_Roy_pregame_%28cropped%29.jpg",
  "Brendan Haywood": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d8/B_Haywood_-_Wizards_vs_Cavs_2009-04-02.jpg/330px-B_Haywood_-_Wizards_vs_Cavs_2009-04-02.jpg",
  "Brent Barry": "https://upload.wikimedia.org/wikipedia/commons/3/3c/Brent_Barry.jpg",
  "Byron Scott": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/46/Byron_scott_91_camp_cropped.png/330px-Byron_scott_91_camp_cropped.png",
  "Carlos Boozer": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2f/Carlos_Boozer.jpg/330px-Carlos_Boozer.jpg",
  "Charles Barkley": "https://upload.wikimedia.org/wikipedia/commons/4/4b/Barkley_Lipofsky.jpg",
  "Charlie Ward": "https://upload.wikimedia.org/wikipedia/commons/e/e2/Charlie_Ward_1991.jpg",
  "Chauncey Billups": "https://upload.wikimedia.org/wikipedia/commons/d/da/Billups.jpg",
  "Chet Walker": "https://upload.wikimedia.org/wikipedia/commons/a/a8/Chet_Walker_1975.jpeg",
  "Chris Wilcox": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/65/Chris_Wilcox.jpg/330px-Chris_Wilcox.jpg",
  "Cliff Hagan": "https://upload.wikimedia.org/wikipedia/commons/c/c2/Cliff_Hagan_1961.jpg",
  "Corey Brewer": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2d/20140101_Corey_Brewer.JPG/330px-20140101_Corey_Brewer.JPG",
  "Corliss Williamson": "https://upload.wikimedia.org/wikipedia/commons/9/90/Corliss_Williamson_Sixers_%28cropped%29.jpg",
  "Craig Ehlo": "https://upload.wikimedia.org/wikipedia/commons/3/38/87-88_Cle_Cavs_%28cropped%29.png",
  "Craig Hodges": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b3/Craig_Hodges_at_the_White_House_%28cropped%29.jpg/330px-Craig_Hodges_at_the_White_House_%28cropped%29.jpg",
  "Darius Songaila": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ec/Darius_Songaila_Wizards.jpg/330px-Darius_Songaila_Wizards.jpg",
  "Darrall Imhoff": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4c/Darrall_Imhoff.png/330px-Darrall_Imhoff.png",
  "Darryn Peterson": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/40/DARRYN_PETERSON_sets_up_for_a_shot_against_the_LA_Clippers%2C_November_17%2C_2026.jpg/330px-DARRYN_PETERSON_sets_up_for_a_shot_against_the_LA_Clippers%2C_November_17%2C_2026.jpg",
  "Dave DeBusschere": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f4/Dave_DeBusschere.jpeg/330px-Dave_DeBusschere.jpeg",
  "Dave Twardzik": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9b/Dave_Twardzik.jpg/330px-Dave_Twardzik.jpg",
  "DeMarre Carroll": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/52/DeMarre_Carroll_2018.jpg/330px-DeMarre_Carroll_2018.jpg",
  "Dennis Johnson": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0d/Dennis_Johnson_Lipofsky.jpg/330px-Dennis_Johnson_Lipofsky.jpg",
  "Derek Fisher": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c2/Derek_Fisher_2010.jpg/330px-Derek_Fisher_2010.jpg",
  "Devean George": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/46/Devean_George_Feb_24_2008_crop.jpg/330px-Devean_George_Feb_24_2008_crop.jpg",
  "Dick Barnett": "https://upload.wikimedia.org/wikipedia/commons/b/b4/Dick_Barnett.jpeg",
  "Dominique Wilkins": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/52/Dominqiue_Slam_Dunk_Contest.jpg/330px-Dominqiue_Slam_Dunk_Contest.jpg",
  "Don Carlson": "https://upload.wikimedia.org/wikipedia/commons/f/f2/Don_Carlson_1948.jpg",
  "Earl Monroe": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a8/Earl_Monroe_WSSU.jpg/330px-Earl_Monroe_WSSU.jpg",
  "Ed Macauley": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e7/Ed_macauley_1948_photo_cropped.jpg/330px-Ed_macauley_1948_photo_cropped.jpg",
  "Elgin Baylor": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e5/Elgin_Baylor_Night_program-%28cropped%29.jpg/330px-Elgin_Baylor_Night_program-%28cropped%29.jpg",
  "Eric Snow": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/23/Eric_Snow.jpg/330px-Eric_Snow.jpg",
  "Etan Thomas": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ee/Etan_Thomas.jpg/330px-Etan_Thomas.jpg",
  "Fat Lever": "https://upload.wikimedia.org/wikipedia/commons/3/3f/Fat_Lever.jpg",
  "Gail Goodrich": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/29/Gail_Goodrich_LA_Lakers.jpeg/330px-Gail_Goodrich_LA_Lakers.jpeg",
  "George Gervin": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d1/George_Gervin_ABA.jpeg/330px-George_Gervin_ABA.jpeg",
  "George McGinnis": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/ca/George_McGinnis.png/330px-George_McGinnis.png",
  "George Mikan": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/59/George_Mikan_1948_Bowman.jpg/330px-George_Mikan_1948_Bowman.jpg",
  "Glen Davis": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/02/Glen_Davis_Washington_at_Orlando_055.jpg/330px-Glen_Davis_Washington_at_Orlando_055.jpg",
  "Hal Greer": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/be/Hal_Greer_1969.jpeg/330px-Hal_Greer_1969.jpeg",
  "Henry Bibby": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4e/Henry_Bibby_playing_against_Santa_Clara%2C_1972_%28cropped%29.jpg/330px-Henry_Bibby_playing_against_Santa_Clara%2C_1972_%28cropped%29.jpg",
  "JJ Redick": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/J._J._Redick.jpg/330px-J._J._Redick.jpg",
  "Jason Kidd": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/27/Jason_Kidd_mavs_allison.jpg/330px-Jason_Kidd_mavs_allison.jpg",
  "Jason Richardson": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/38/Jason_Richardson.jpg/330px-Jason_Richardson.jpg",
  "Jason Terry": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/36/Jason_Terry_3_%28cropped%29.jpg/330px-Jason_Terry_3_%28cropped%29.jpg",
  "Jerry West": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5a/Jerry_West_1972.jpeg/330px-Jerry_West_1972.jpeg",
  "Jim Loscutoff": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/35/Jim_Loscutoff%2C_Boston_Celtics.jpg/330px-Jim_Loscutoff%2C_Boston_Celtics.jpg",
  "Jim McMillian": "https://upload.wikimedia.org/wikipedia/commons/d/d6/Jim_McMillian_Bologna.jpg",
  "Jim Pollard": "https://upload.wikimedia.org/wikipedia/commons/3/3f/Jim_Pollard_1948.jpg",
  "John Havlicek": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4d/John_Havliceck%2C_Boston_Celtics%2C_1960s.jpg/330px-John_Havliceck%2C_Boston_Celtics%2C_1960s.jpg",
  "Johnny Newman": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4d/Johnny-Newman-circa-1993-1994.jpg/330px-Johnny-Newman-circa-1993-1994.jpg",
  "Julius Erving": "https://upload.wikimedia.org/wikipedia/commons/9/9d/Erving_Lipofsky.jpg",
  "K.C. Jones": "https://upload.wikimedia.org/wikipedia/commons/4/46/K.C._Jones_-_Boston_celtics_1960_%28cropped%29.JPG",
  "Kareem Abdul-Jabbar": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/98/Kareem-Abdul-Jabbar_Lipofsky_%28HQ%29_%28cropped%29_%28b%29.jpg/330px-Kareem-Abdul-Jabbar_Lipofsky_%28HQ%29_%28cropped%29_%28b%29.jpg",
  "Keith Erickson": "https://upload.wikimedia.org/wikipedia/commons/c/cb/Keith_Erickson_1976.JPG",
  "Kemba Walker": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/97/Kemba_Walker_%2831281786340%29_%28cropped%29.jpg/330px-Kemba_Walker_%2831281786340%29_%28cropped%29.jpg",
  "Kenny Smith": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8c/Kenny_cropped_92.jpg/330px-Kenny_cropped_92.jpg",
  "Kevin Willis": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0b/KevinWillisMichigan.jpg/330px-KevinWillisMichigan.jpg",
  "Kurt Thomas": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fe/Kurt_Thomas_posing.jpg/330px-Kurt_Thomas_posing.jpg",
  "Lamar Odom": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/85/Lamar_Odom_2.jpg/330px-Lamar_Odom_2.jpg",
  "Landry Fields": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/24/Landry_Fields_March_2012.jpg/330px-Landry_Fields_March_2012.jpg",
  "Larry Nance": "https://upload.wikimedia.org/wikipedia/commons/2/26/Larry_Nance_-_Phoenix_Suns.jpg",
  "Leandro Barbosa": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/83/Lbarbosa.jpg/330px-Lbarbosa.jpg",
  "Lionel Hollins": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bb/Lionel_Hollins.jpg/330px-Lionel_Hollins.jpg",
  "Luke Ridnour": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/40/Luke_Ridnour.jpg/330px-Luke_Ridnour.jpg",
  "Mark Aguirre": "https://upload.wikimedia.org/wikipedia/commons/7/76/Lipofsky_Mark_Aguirre.jpg",
  "Maurice Lucas": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f5/Maurice_Lucas.jpg/330px-Maurice_Lucas.jpg",
  "Mehmet Okur": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/01/Mehmet_Okur_%28cropped%29.jpg/330px-Mehmet_Okur_%28cropped%29.jpg",
  "Michael Finley": "https://upload.wikimedia.org/wikipedia/commons/1/1e/Michael_Finley_Dallas_Mavericks_2005_%28cropped%29.jpg",
  "Mickael Pietrus": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8a/Mickael_Pietrus.jpg/330px-Mickael_Pietrus.jpg",
  "Mike James": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/ce/MikeJames.jpg/330px-MikeJames.jpg",
  "Nate Robinson": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/42/Nate_Robinson.jpg/330px-Nate_Robinson.jpg",
  "Oscar Robertson": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a1/Oscar_Robertson_1960.jpeg/330px-Oscar_Robertson_1960.jpeg",
  "Otis Thorpe": "https://upload.wikimedia.org/wikipedia/commons/9/95/Otis_Thorpe_1986-87.jpg",
  "Patrick Ewing": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/da/Patrick_Ewing_ca._1995.jpg/330px-Patrick_Ewing_ca._1995.jpg",
  "Raja Bell": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/25/Raja_Bell_Suns_2007-08_%281%29.jpg/330px-Raja_Bell_Suns_2007-08_%281%29.jpg",
  "Rashard Lewis": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c7/Rashard_Lewis_Wizards_2.jpg/330px-Rashard_Lewis_Wizards_2.jpg",
  "Reggie Evans": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/70/Reggie_evans_%28basketball%29.jpg/330px-Reggie_evans_%28basketball%29.jpg",
  "Richard Hamilton": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/66/Hamilton_free_throw.jpg/330px-Hamilton_free_throw.jpg",
  "Rick Fox": "https://upload.wikimedia.org/wikipedia/commons/9/90/Lipofsky-Rick_Fox.jpg",
  "Ricky Davis": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3c/Ricky_Davis_2007-12-30.jpg/330px-Ricky_Davis_2007-12-30.jpg",
  "Rik Smits": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fb/Opdracht_GPD_Rick_Smits%2C_Bestanddeelnr_933-6989.jpg/330px-Opdracht_GPD_Rick_Smits%2C_Bestanddeelnr_933-6989.jpg",
  "Robert Horry": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e6/Robert_Horry.jpg/330px-Robert_Horry.jpg",
  "Rudy LaRusso": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f1/Rudy_LaRusso.png/330px-Rudy_LaRusso.png",
  "Sam Jones": "https://upload.wikimedia.org/wikipedia/commons/6/6c/Sam_Jones%2C_Boston_Celtics%2C_1969.jpg",
  "Sean Elliott": "https://upload.wikimedia.org/wikipedia/commons/b/bb/Sean_Elliott_-_Arizona_Wildcats.jpg",
  "Shawn Marion": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c5/Shawn_Marion_2013-03-27_%281%29.jpg/330px-Shawn_Marion_2013-03-27_%281%29.jpg",
  "Sidney Moncrief": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3d/Sidney_Moncrief_Arkansas.jpg/330px-Sidney_Moncrief_Arkansas.jpg",
  "Slater Martin": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bd/Slater_Martin_%281%29.jpeg/330px-Slater_Martin_%281%29.jpeg",
  "Spud Webb": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/89/Anthony_%27Spud%27_Webb_%28cropped%29.jpg/330px-Anthony_%27Spud%27_Webb_%28cropped%29.jpg",
  "Stephen Jackson": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/af/StephenJacksonCrop.jpg/330px-StephenJacksonCrop.jpg",
  "Steve Nash": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/32/SteveNash3_%28cropped%29.jpg/330px-SteveNash3_%28cropped%29.jpg",
  "Tom Heinsohn": "https://upload.wikimedia.org/wikipedia/commons/0/05/Tom_Heinsohn.jpg",
  "Vern Mikkelsen": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c6/Vern_Mikkelsen.jpeg/330px-Vern_Mikkelsen.jpeg",
  "Walt Frazier": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/32/Walt_Frazier_1977.jpeg/330px-Walt_Frazier_1977.jpeg",
  "Walter Davis": "https://upload.wikimedia.org/wikipedia/commons/c/c4/Walter_Davis_-_Phoenix_Suns.jpg",
  "Willis Reed": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4f/Willis_Reed_1972_publicity_photo.jpg/330px-Willis_Reed_1972_publicity_photo.jpg",
  "Wilt Chamberlain": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/11/Wilt_Chamberlain_1960_%28cropped%29_%28cropped%29.jpg/330px-Wilt_Chamberlain_1960_%28cropped%29_%28cropped%29.jpg",
  "World B. Free": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8a/LloydFree2.jpg/330px-LloydFree2.jpg",
};

export function isCdnSilhouetteNbaId(nbaId: string): boolean {
  return Boolean(nbaId) && CDN_SILHOUETTE_NBA_IDS.has(nbaId);
}

/** True when the NBA CDN headshot should not be shown (blank silhouette or post-career photo). */
export function isCdnHeadshotUnusable(nbaId: string): boolean {
  return isCdnSilhouetteNbaId(nbaId) || CDN_NON_PLAYER_NBA_IDS.has(nbaId) || CDN_UNVERIFIED_CLASSIC_NBA_IDS.has(nbaId);
}

export function getClassicHeadshotUrl(playerName: string): string | null {
  return CLASSIC_HEADSHOT_URLS_BY_NAME[playerName] ?? null;
}

export function resolvePlayerHeadshotUrl(
  player: { name: string; nbaId: string },
  cdnAvailable: boolean
): string | null {
  if (cdnAvailable && player.nbaId && !isCdnHeadshotUnusable(player.nbaId)) {
    return `https://cdn.nba.com/headshots/nba/latest/260x190/${player.nbaId}.png`;
  }
  return getClassicHeadshotUrl(player.name);
}
