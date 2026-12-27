/**
 * Verified classic portrait URLs (Wikimedia Commons) and exact set of NBA IDs
 * for which cdn.nba.com returns HTTP 200 with a 4937-byte blank silhouette PNG.
 */
export const CDN_SILHOUETTE_NBA_IDS: ReadonlySet<string> = new Set(["2","7","9","21","22","26","36","43","44","61","73","76","84","90","96","109","121","137","140","145","157","166","168","175","177","180","181","184","187","198","213","215","234","238","243","244","246","251","262","270","271","278","283","285","288","291","293","295","296","299","317","328","333","339","345","349","361","363","369","378","381","412","433","436","461","467","469","470","677","679","703","714","717","727","760","767","769","770","781","788","892","894","896","899","911","913","921","935","965","976","1008","1088","1453","1454","1472","1499","1517","1536","1593","1622","1712","1729","1733","1740","1885","1888","1890","1904","1905","1908","1922","1952","2036","2041","2042","2052","2060","2198","2202","2203","2206","2209","2217","2229","2239","2246","2402","2404","2430","2443","2501","2554","2557","2567","2586","2740","2753","76011","76015","76016","76017","76027","76046","76070","76082","76105","76107","76130","76133","76162","76168","76195","76222","76233","76238","76247","76253","76272","76296","76329","76330","76342","76344","76351","76359","76362","76373","76385","76392","76413","76414","76421","76441","76444","76458","76489","76497","76500","76508","76524","76525","76533","76542","76564","76616","76618","76620","76647","76649","76673","76674","76680","76709","76711","76733","76734","76753","76754","76821","76826","76828","76832","76838","76843","76874","76876","76889","76890","76895","76902","76912","76916","76948","76981","76983","76988","76993","77019","77023","77030","77034","77043","77074","77087","77093","77115","77133","77141","77149","77152","77166","77167","77174","77177","77185","77188","77193","77215","77235","77328","77333","77340","77346","77353","77373","77376","77384","77394","77395","77409","77411","77419","77420","77431","77474","77480","77487","77525","77528","77532","77533","77535","77550","77551","77554","77558","77582","77584","77593","77626","77630","77636","77685","77691","77692","77693","77715","77721","77751","77819","77820","77839","77855","77867","77873","77879","77886","77917","77936","77966","77973","77974","77984","77986","77987","77993","78003","78014","78045","78055","78122","78133","78149","78151","78199","78238","78335","78347","78350","78351","78387","78409","78435","78440","78460","78466","78473","78482","78530","78532","78537","78549","78561","100263","101115","101126","101154","101155","200750","200769","200783","201175","201947","202361"]);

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
  "17", // Clyde Drexler
  "699", // Brent Barry
  "200755", // JJ Redick
  "202689", // Kemba Walker
  "201960", // DeMarre Carroll
  "201147", // Corey Brewer
  "76804", // George Gervin
  "1517", // Bobby Jackson (now an NBA assistant coach)
  "1563", // Kevin Ollie (coach photo)
  "201168", // Tiago Splitter (coach photo)
  "201582", // Alexis Ajinca (staff photo)
  "201975", // Jodie Meeks (staff photo)
  "202066", // Garrett Temple (staff photo)
  "202328", // Greg Monroe (staff photo)
]);

/**
 * NBA IDs whose cdn.nba.com photo has not been checked yet. Treated as unusable until
 * checked: they show a playing-era Wikimedia photo if we have one, else the initials badge.
 */
export const CDN_UNVERIFIED_CLASSIC_NBA_IDS: ReadonlySet<string> = new Set<string>([
  // Empty: every card nbaId was checked against cdn.nba.com on 2026-12-11.
]);

/**
 * Playing-era photos only (taken while the player was active, including college for
 * older players). Used when the NBA.com photo is blank or post-career, and as a fallback
 * when cdn.nba.com is unreachable. Players with no playing-era photo show the initials badge.
 */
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
  "Jack Sikma": "https://upload.wikimedia.org/wikipedia/commons/5/54/Jack_Sikma_1978.jpg",
  "Danny Ainge": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/49/Danny_Ainge_BYU.jpg/330px-Danny_Ainge_BYU.jpg",
  "Muggsy Bogues": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/73/Tyrone_Bogues%2C_Duke_Chronicle_1985-11-21.jpg/330px-Tyrone_Bogues%2C_Duke_Chronicle_1985-11-21.jpg",
  "Mike Gminski": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/14/Mike_Gminski%2C_Duke_Chronicle_1979-02-15.jpg/330px-Mike_Gminski%2C_Duke_Chronicle_1979-02-15.jpg",
  "Tom Chambers": "https://upload.wikimedia.org/wikipedia/commons/7/78/TomChambersSEA.png",
  "Doug Collins": "https://upload.wikimedia.org/wikipedia/commons/d/d4/Doug_Collins_ISU.jpg",
  "Glenn Robinson": "https://upload.wikimedia.org/wikipedia/commons/4/45/Glenn_Robinson_2003_cropped.jpg",
  "Guy Rodgers": "https://upload.wikimedia.org/wikipedia/commons/3/3d/Guy_Rodgers_%28cropped%29.jpg",
  "John Johnson": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b6/John_Johnson_Iowa.jpg/330px-John_Johnson_Iowa.jpg",
  "Lucius Allen": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/39/Walt_Frazier_and_Lucius_Allen.jpeg/330px-Walt_Frazier_and_Lucius_Allen.jpeg",
  "Nate Williams": "https://upload.wikimedia.org/wikipedia/commons/1/19/Nate_Williams_1968.jpeg",
  "Chris Mihm": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d2/Chris_Mihm_in_2005.jpg/330px-Chris_Mihm_in_2005.jpg",
  "Scott Wedman": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6c/Scott_Wedman.jpeg/330px-Scott_Wedman.jpeg",
  "Ralph Sampson": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2f/Hakeem_Olajuwon-Bill_Fitch-Ralph_Sampson.jpg/330px-Hakeem_Olajuwon-Bill_Fitch-Ralph_Sampson.jpg",
  "Shane Battier": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/66/Shane_Battier_Houston.jpg/330px-Shane_Battier_Houston.jpg",
  "Lindsey Hunter": "https://upload.wikimedia.org/wikipedia/commons/8/81/Lindsey_Hunter.jpg",
  "Mike Riordan": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2c/1967_-_Mike_Riordan_-_Allentown_Jets_-_Allentown_PA_%28cropped%29.jpg/330px-1967_-_Mike_Riordan_-_Allentown_Jets_-_Allentown_PA_%28cropped%29.jpg",
  "Brad Daugherty": "https://upload.wikimedia.org/wikipedia/commons/e/eb/87-88_Cle_Cavs_%28cropped%29brad.png",
  "Cedric Maxwell": "https://upload.wikimedia.org/wikipedia/commons/5/5d/Cedric_Maxwell_UNCC.jpg",
  "John Starks": "https://upload.wikimedia.org/wikipedia/commons/1/11/Lipofsky-John_Starks.jpg",
  "Manute Bol": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/92/Manute_Bol_at_Bridgeport_Knights_1984_%28cropped%29.jpg/330px-Manute_Bol_at_Bridgeport_Knights_1984_%28cropped%29.jpg",
  "Tom Gola": "https://upload.wikimedia.org/wikipedia/commons/6/65/Tom_Gola_1953.JPG",
  "Al Attles": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6e/Al_Attles_1970_%28cropped%29.JPG/330px-Al_Attles_1970_%28cropped%29.JPG",
  "Tom Meschery": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f0/Tom_Meschery_1965.jpg/330px-Tom_Meschery_1965.jpg",
  "Willie Naulls": "https://upload.wikimedia.org/wikipedia/commons/c/c6/Willie_Naulls.jpg",
  "Wayne Hightower": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7f/Wayne_Hightower_1969_front.jpg/330px-Wayne_Hightower_1969_front.jpg",
  "Brian Cook": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/20/Brian_Cook.jpg/330px-Brian_Cook.jpg",
  "Delonte West": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d3/Delonte_West_Celtics.jpg/330px-Delonte_West_Celtics.jpg",
  "Trenton Hassell": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8a/Trenton_Hassell_cropped.jpg/330px-Trenton_Hassell_cropped.jpg",
  "Ryan Gomes": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/74/Ryan_Gomes.jpg/330px-Ryan_Gomes.jpg",
  "Craig Smith": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9c/Craig_Smith_Clippers.jpg/330px-Craig_Smith_Clippers.jpg",
  "Chucky Atkins": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e4/Chucky_Atkins_cropped.jpg/330px-Chucky_Atkins_cropped.jpg",
  "Bill Bridges": "https://upload.wikimedia.org/wikipedia/commons/e/ee/BillBridges.png",
  "Christian Laettner": "https://upload.wikimedia.org/wikipedia/commons/7/72/Duke_MBB_1988-89_card_-_Christian_Laettner_front.jpg",
  "Rod Thorn": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f6/Rod_Thorn.jpg/330px-Rod_Thorn.jpg",
  "Truck Robinson": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/18/Truck_Robinson.jpeg/330px-Truck_Robinson.jpeg",
  "Lenny Wilkens": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/78/Lenny_Wilkens_1968_%28cropped%29.jpeg/330px-Lenny_Wilkens_1968_%28cropped%29.jpeg",
  "Slick Watts": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e6/Slick_Watts.png/330px-Slick_Watts.png",
  "Walt Hazzard": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/00/Walt_Hazzard_holding_Lakers_jersey.jpg/330px-Walt_Hazzard_holding_Lakers_jersey.jpg",
  "Happy Hairston": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a2/Happy_Hairston_1974.jpg/330px-Happy_Hairston_1974.jpg",
  "Zelmo Beaty": "https://upload.wikimedia.org/wikipedia/commons/8/8a/Zelmo_Beaty_1966.JPG",
  "Mel Counts": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2d/Mel_Counts_OSU.jpg/330px-Mel_Counts_OSU.jpg",
  "Don Ohl": "https://upload.wikimedia.org/wikipedia/commons/9/9d/1961%E2%80%9362_Fleer_-_Don_Ohl_%28cropped%29.png",
  "Rick Roberson": "https://upload.wikimedia.org/wikipedia/commons/3/38/Rick_Roberson.png",
  "Jeff McInnis": "https://upload.wikimedia.org/wikipedia/commons/0/01/Jeff_McInnis_Bobcats_tightly_cropped.jpg",
  "Tony Battie": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/81/Tony_Battie.jpg/330px-Tony_Battie.jpg",
  "Kevin Ollie": "https://upload.wikimedia.org/wikipedia/commons/0/05/Kevin_Ollie.jpg",
  "Tiago Splitter": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e3/Splitter_right.JPG/330px-Splitter_right.JPG",
  "Jodie Meeks": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9e/Jodie_Meeks_%2832868539977%29_%28cropped%29.jpg/330px-Jodie_Meeks_%2832868539977%29_%28cropped%29.jpg",
  "Alexis Ajinca": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/64/Alexis_Ajinca_Pelicans_%28cropped%29.jpg/330px-Alexis_Ajinca_Pelicans_%28cropped%29.jpg",
  "Greg Monroe": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6e/Greg_Monroe_Player_Introductions_%28cropped%29.jpg/330px-Greg_Monroe_Player_Introductions_%28cropped%29.jpg",
  "Garrett Temple": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bb/Garrett_Temple.jpg/330px-Garrett_Temple.jpg",
  "World B. Free": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8a/LloydFree2.jpg/330px-LloydFree2.jpg",
  "Andris Biedrins": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1f/Andris_Biedrins_cropped.jpg/330px-Andris_Biedrins_cropped.jpg",
  "Danny Ferry": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6a/1986_Duke_v_Navy_-_Danny_Ferry_pull_back.jpg/330px-1986_Duke_v_Navy_-_Danny_Ferry_pull_back.jpg",
  "DeShawn Stevenson": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d4/DeShawn_Stevenson_5.jpg/330px-DeShawn_Stevenson_5.jpg",
  "Earl Clark": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/20/Earl_Clark_Orlando_Magic_cropped.jpg/330px-Earl_Clark_Orlando_Magic_cropped.jpg",
  "Juwan Howard": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/87/Juwan_Howard_12-10-2006-crop.jpg/330px-Juwan_Howard_12-10-2006-crop.jpg",
  "Keith Bogans": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f4/Keith_Bogans_cropped.jpg/330px-Keith_Bogans_cropped.jpg",
  "Michael Cage": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/68/Michael_Cage_1982%E2%80%9383.png/330px-Michael_Cage_1982%E2%80%9383.png",
  "Vladimir Radmanovic": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c7/Vladimir_Radmanovic.jpg/330px-Vladimir_Radmanovic.jpg",
};

/**
 * Optional framing for Wikimedia photos that are action shots: x/y are the face centre
 * as a percentage of the photo, zoom is relative to a plain cover crop, aspect is width/height.
 */
export interface HeadshotFocus { x: number; y: number; zoom: number; aspect: number }

export const CLASSIC_HEADSHOT_FOCUS_BY_NAME: Record<string, HeadshotFocus> = {
  "Jack Sikma": { x: 55, y: 15, zoom: 2, aspect: 0.564 },
  "Danny Ainge": { x: 55, y: 29, zoom: 3.5, aspect: 0.653 },
  "Muggsy Bogues": { x: 52, y: 13, zoom: 3, aspect: 0.891 },
  "Mike Gminski": { x: 88, y: 30, zoom: 3, aspect: 0.877 },
  "Tom Chambers": { x: 47, y: 14, zoom: 2.4, aspect: 0.761 },
  "Doug Collins": { x: 40, y: 25, zoom: 2, aspect: 0.686 },
  "Glenn Robinson": { x: 38, y: 33, zoom: 2.2, aspect: 0.508 },
  "Guy Rodgers": { x: 50, y: 14, zoom: 3.5, aspect: 0.666 },
  "John Johnson": { x: 55, y: 14, zoom: 3, aspect: 0.793 },
  "Lucius Allen": { x: 72, y: 10, zoom: 2.6, aspect: 0.728 },
  "Nate Williams": { x: 45, y: 8, zoom: 3, aspect: 0.431 },
  "Chris Mihm": { x: 40, y: 8, zoom: 2.6, aspect: 0.474 },
  "Scott Wedman": { x: 75, y: 10, zoom: 2.5, aspect: 0.862 },
  "Ralph Sampson": { x: 80, y: 8, zoom: 3, aspect: 0.754 },
  "Shane Battier": { x: 42, y: 20, zoom: 1.6, aspect: 0.811 },
  "Lindsey Hunter": { x: 40, y: 8, zoom: 4, aspect: 0.555 },
  "Mike Riordan": { x: 50, y: 15, zoom: 1.8, aspect: 0.749 },
  "Bill Bridges": { x: 45, y: 12, zoom: 2.4, aspect: 0.714 },
  "Christian Laettner": { x: 48, y: 40, zoom: 2, aspect: 0.703 },
  "Rod Thorn": { x: 45, y: 12, zoom: 2.6, aspect: 0.631 },
  "Truck Robinson": { x: 50, y: 41, zoom: 2.6, aspect: 0.476 },
};

export function getClassicHeadshotFocus(playerName: string): HeadshotFocus | null {
  return CLASSIC_HEADSHOT_FOCUS_BY_NAME[playerName] ?? null;
}

/** Absolute-position style that centres the focus point in a square box, clamped to the photo edges. */
export function headshotFocusStyle(f: HeadshotFocus): Record<string, string> {
  const w = f.zoom * Math.max(1, f.aspect);
  const h = f.zoom * Math.max(1, 1 / f.aspect);
  const clamp = (v: number, lo: number) => Math.min(0, Math.max(lo, v));
  const left = clamp(0.5 - (f.x / 100) * w, 1 - w);
  const top = clamp(0.5 - (f.y / 100) * h, 1 - h);
  return {
    position: 'absolute',
    maxWidth: 'none',
    width: `${w * 100}%`,
    height: `${h * 100}%`,
    left: `${left * 100}%`,
    top: `${top * 100}%`,
  };
}

/**
 * Playing-era photos, hosted with the app (public/headshots). They win over
 * both NBA.com and Wikimedia. Key by name for every card of that player, or by
 * "Name|TEAM" for one team only (that key wins over the name key).
 */
export const CUSTOM_HEADSHOT_URLS: Record<string, string> = {
  'Steve Nash|DAL': '/headshots/steve-nash-dal.jpg',
  'Steve Nash|LAL': '/headshots/steve-nash-lal.jpg',
  'Kawhi Leonard|SAS': '/headshots/kawhi-leonard-sas.jpg',
  'Kawhi Leonard|LAC': '/headshots/kawhi-leonard-lac.jpg',
  'Jason Kidd|NJN': '/headshots/jason-kidd-njn.jpg',
  'Jason Kidd|NYK': '/headshots/jason-kidd-nyk.jpg',
  'Dennis Johnson': '/headshots/dennis-johnson.jpg',
  'Lou Hudson': '/headshots/lou-hudson.jpg',
  'Tim Hardaway': '/headshots/tim-hardaway.jpg',
  'Jack Sikma': '/headshots/jack-sikma.jpg',
  'Terry Cummings': '/headshots/terry-cummings.jpg',
  'Calvin Natt': '/headshots/calvin-natt.jpg',
  'Maurice Cheeks': '/headshots/maurice-cheeks.jpg',
  'Alex English': '/headshots/alex-english.jpg',
  // Career photos for cards with no usable NBA or Wikimedia portrait.
  'Aaron James': '/headshots/aaron-james.jpg',
  'Aaron McKie': '/headshots/aaron-mckie.jpg',
  'Allen Leavell': '/headshots/allen-leavell.jpg',
  'Alton Lister': '/headshots/alton-lister.jpg',
  'Antonio Davis': '/headshots/antonio-davis.jpg',
  'B.J. Armstrong': '/headshots/bj-armstrong.jpg',
  'Ben Poquette': '/headshots/ben-poquette.jpg',
  'Bill Laimbeer': '/headshots/bill-laimbeer.jpg',
  'Bob Dandridge': '/headshots/bob-dandridge.jpg',
  'Bobby Jackson': '/headshots/bobby-jackson.jpg',
  'Bobby Phills': '/headshots/bobby-phills.jpg',
  'Bryon Russell': '/headshots/bryon-russell.jpg',
  'Buck Williams': '/headshots/buck-williams.jpg',
  'Butch Beard': '/headshots/butch-beard.jpg',
  'Caleb Wilson': '/headshots/caleb-wilson.jpg',
  'Carl Herrera': '/headshots/carl-herrera.jpg',
  'Carl Nicks': '/headshots/carl-nicks.jpg',
  'Cedric Ceballos': '/headshots/cedric-ceballos.jpg',
  'Charles Davis': '/headshots/charles-davis.jpg',
  'Charles Shackleford': '/headshots/charles-shackleford.jpg',
  'Charles Smith': '/headshots/charles-smith.jpg',
  'Charlie Johnson': '/headshots/charlie-johnson.jpg',
  'Chico Vaughn': '/headshots/chico-vaughn.jpg',
  'Chris Ford': '/headshots/chris-ford.jpg',
  'Chris Mills': '/headshots/chris-mills.jpg',
  'Chris Whitney': '/headshots/chris-whitney.jpg',
  'Cliff Robinson': '/headshots/cliff-robinson.jpg',
  'Clifford Ray': '/headshots/clifford-ray.jpg',
  'Clifford Robinson': '/headshots/clifford-robinson.jpg',
  'Clyde Drexler': '/headshots/clyde-drexler.jpg',
  'Corky Calhoun': '/headshots/corky-calhoun.jpg',
  'Cornell Warner': '/headshots/cornell-warner.jpg',
  'Courtney Alexander': '/headshots/courtney-alexander.jpg',
  'Dajuan Wagner': '/headshots/dajuan-wagner.jpg',
  'Danny Schayes': '/headshots/danny-schayes.jpg',
  'Darrell Griffith': '/headshots/darrell-griffith.jpg',
  'Dee Brown': '/headshots/dee-brown.jpg',
  'Derek Harper': '/headshots/derek-harper.jpg',
  'Derrek Dickey': '/headshots/derrek-dickey.jpg',
  'Detlef Schrempf': '/headshots/detlef-schrempf.jpg',
  'Dick Garrett': '/headshots/dick-garrett.jpg',
  'Doc Rivers': '/headshots/doc-rivers.jpg',
  'Don Ford': '/headshots/don-ford.jpg',
  'Donnie Freeman': '/headshots/donnie-freeman.jpg',
  'E.C. Coleman': '/headshots/ec-coleman.jpg',
  'Ed Pinckney': '/headshots/ed-pinckney.jpg',
  'Eric Williams': '/headshots/eric-williams.jpg',
  'Ervin Johnson': '/headshots/ervin-johnson.jpg',
  'Francisco Elson': '/headshots/francisco-elson.jpg',
  'Fred Brown': '/headshots/fred-brown.jpg',
  'Freddie Boyd': '/headshots/freddie-boyd.jpg',
  'Gary Phillips': '/headshots/gary-phillips.jpg',
  'George Johnson': '/headshots/george-johnson.jpg',
  'Greg Anthony': '/headshots/greg-anthony.jpg',
  'Greg Grant': '/headshots/greg-grant.jpg',
  'Horace Grant': '/headshots/horace-grant.jpg',
  'Hot Rod Williams': '/headshots/hot-rod-williams.jpg',
  'Isaac Austin': '/headshots/isaac-austin.jpg',
  'Jack McMahon': '/headshots/jack-mcmahon.jpg',
  'Jamal Mashburn': '/headshots/jamal-mashburn.jpg',
  'James Hardy': '/headshots/james-hardy.jpg',
  'Jason Caffey': '/headshots/jason-caffey.jpg',
  'Jeff Judkins': '/headshots/jeff-judkins.jpg',
  'Jeff Wilkins': '/headshots/jeff-wilkins.jpg',
  'Jerome Kersey': '/headshots/jerome-kersey.jpg',
  'Jim Davis': '/headshots/jim-davis.jpg',
  'Jim McElroy': '/headshots/jim-mcelroy.jpg',
  'Jim Washington': '/headshots/jim-washington.jpg',
  'Joe Caldwell': '/headshots/joe-caldwell.jpg',
  'Joe Meriweather': '/headshots/joe-meriweather.jpg',
  'John Bagley': '/headshots/john-bagley.jpg',
  'John Paxson': '/headshots/john-paxson.jpg',
  'Johnny Dawkins': '/headshots/johnny-dawkins.jpg',
  'Johnny Egan': '/headshots/johnny-egan.jpg',
  'Jon McGlocklin': '/headshots/jon-mcglocklin.jpg',
  'Jumaine Jones': '/headshots/jumaine-jones.jpg',
  'Kevin Gamble': '/headshots/kevin-gamble.jpg',
  'Kwame Brown': '/headshots/kwame-brown.jpg',
  'Larry Johnson': '/headshots/larry-johnson.jpg',
  'Latrell Sprewell': '/headshots/latrell-sprewell.jpg',
  'Lewis Lloyd': '/headshots/lewis-lloyd.jpg',
  'Luc Longley': '/headshots/luc-longley.jpg',
  'M.L. Carr': '/headshots/ml-carr.jpg',
  'Mark Jackson': '/headshots/mark-jackson.jpg',
  'Mark Price': '/headshots/mark-price.jpg',
  'Mark West': '/headshots/mark-west.jpg',
  'Marko Jaric': '/headshots/marko-jaric.jpg',
  'Meleek Thomas': '/headshots/meleek-thomas.jpg',
  'Michael Cooper': '/headshots/michael-cooper.jpg',
  'Mike Dunleavy|MIL': '/headshots/mike-dunleavy.jpg',
  'Norm Nixon': '/headshots/norm-nixon.jpg',
  'Otto Moore': '/headshots/otto-moore.jpg',
  'Paul Griffin': '/headshots/paul-griffin.jpg',
  'Paul Pressey': '/headshots/paul-pressey.jpg',
  'Popeye Jones': '/headshots/popeye-jones.jpg',
  'Quintin Dailey': '/headshots/quintin-dailey.jpg',
  'Randy Breuer': '/headshots/randy-breuer.jpg',
  'Rich Kelley': '/headshots/rich-kelley.jpg',
  'Richard Dumas': '/headshots/richard-dumas.jpg',
  'Richie Guerin': '/headshots/richie-guerin.jpg',
  'Rick Mahorn': '/headshots/rick-mahorn.jpg',
  'Rick Robey': '/headshots/rick-robey.jpg',
  'Rickey Green': '/headshots/rickey-green.jpg',
  'Ricky Pierce': '/headshots/ricky-pierce.jpg',
  'Robert Reid': '/headshots/robert-reid.jpg',
  'Rod Higgins': '/headshots/rod-higgins.jpg',
  'Rodney White': '/headshots/rodney-white.jpg',
  'Ron Anderson': '/headshots/ron-anderson.jpg',
  'Ron Harper': '/headshots/ron-harper.jpg',
  'Sarunas Marciulionis': '/headshots/sarunas-marciulionis.jpg',
  'Sedale Threatt': '/headshots/sedale-threatt.jpg',
  'Sidney Green': '/headshots/sidney-green.jpg',
  'Spencer Haywood': '/headshots/spencer-haywood.jpg',
  'Stacey Augmon': '/headshots/stacey-augmon.jpg',
  'T.R. Dunn': '/headshots/tr-dunn.jpg',
  'Terry Catledge': '/headshots/terry-catledge.jpg',
  'Terry Porter': '/headshots/terry-porter.jpg',
  'Tom Gugliotta': '/headshots/tom-gugliotta.jpg',
  'Tree Rollins': '/headshots/tree-rollins.jpg',
  'Tyrone Hill': '/headshots/tyrone-hill.jpg',
  'Vernon Maxwell': '/headshots/vernon-maxwell.jpg',
  'Vinnie Johnson': '/headshots/vinnie-johnson.jpg',
  'Wayne Cooper': '/headshots/wayne-cooper.jpg',
  'Will Perdue': '/headshots/will-perdue.jpg',
};

export function getCustomHeadshotUrl(player: { name: string; teamAbbr?: string }): string | null {
  return (
    (player.teamAbbr ? CUSTOM_HEADSHOT_URLS[`${player.name}|${player.teamAbbr}`] : undefined) ??
    CUSTOM_HEADSHOT_URLS[player.name] ??
    null
  );
}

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
  player: { name: string; nbaId: string; teamAbbr?: string },
  cdnAvailable: boolean
): string | null {
  const custom = getCustomHeadshotUrl(player);
  if (custom) return custom;
  if (cdnAvailable && player.nbaId && !isCdnHeadshotUnusable(player.nbaId)) {
    return `https://cdn.nba.com/headshots/nba/latest/260x190/${player.nbaId}.png`;
  }
  return getClassicHeadshotUrl(player.name);
}
