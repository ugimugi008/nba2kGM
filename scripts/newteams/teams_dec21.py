"""Seven team-seasons added Dec 21, 2026. Ratings: OVR, Inside, Shooting, Playmaking, Defense, Rebounding.
2K12/2K13 Lakers stars use the real 2K launch ratings (2K12: Kobe 94, Gasol 86, Bynum 79;
2K13: Howard 95, Kobe 93, Gasol 87, Nash 87, Jamison 77); everyone else is scaled against similar cards.
Stats rows come from the Basketball-Reference team pages (stats_dec21.txt)."""

# team, year, edition, isHistoric, id prefix
TEAMS = [
    ('CLE', 2010, "Classic '10", True),
    ('CHI', 1995, "Classic '95", True),
    ('GSW', 2011, "Classic '11", True),
    ('LAL', 2012, '2K12', False),
    ('LAL', 2013, '2K13', False),
    ('ORL', 2004, "Classic '04", True),
    ('CLE', 1996, "Classic '96", True),
]

# team+year: [(cardId, name, pos, brefId, nbaId, jersey, ovr, ins, sht, ply, dfn, reb)]
CARDS = {
    'CLE2010': [
        ('scr_lebron_cle_2010', 'LeBron James', 'SF', 'jamesle01', '2544', '23', 98, 98, 86, 95, 94, 84),
        ('scr_mowilliams_cle_2010', 'Mo Williams', 'PG', 'willima01', '2590', '2', 84, 75, 89, 82, 72, 50),
        ('scr_jamison_cle_2010', 'Antawn Jamison', 'PF', 'jamisan01', '1712', '4', 83, 84, 82, 66, 72, 80),
        ('scr_shaq_cle_2010', "Shaquille O'Neal", 'C', 'onealsh01', '406', '33', 81, 88, 45, 62, 76, 82),
        ('scr_varejao_cle_2010', 'Anderson Varejao', 'PF', 'varejan01', '2760', '17', 79, 78, 50, 62, 86, 85),
        ('scr_dwest_cle_2010', 'Delonte West', 'SG', 'westde01', '2753', '13', 77, 74, 77, 77, 79, 52),
        ('scr_aparker_cle_2010', 'Anthony Parker', 'SG', 'parkean01', '1515', '18', 76, 66, 84, 70, 78, 50),
        ('scr_zydrunas_cle_2010', 'Zydrunas Ilgauskas', 'C', 'ilgauzy01', '980', '11', 76, 76, 77, 56, 74, 78),
        ('scr_hickson_cle_2010', 'J.J. Hickson', 'PF', 'hicksjj01', '201581', '21', 74, 82, 55, 48, 68, 74),
    ],
    'CHI1995': [
        ('scr_jordan_chi_1995', 'Michael Jordan', 'SG', 'jordami01', '893', '45', 95, 96, 90, 88, 94, 72),
        ('scr_pippen_chi_1995', 'Scottie Pippen', 'SF', 'pippesc01', '937', '33', 95, 88, 82, 90, 98, 84),
        ('scr_kukoc_chi_1995', 'Toni Kukoc', 'SF', 'kukocto01', '389', '7', 84, 82, 84, 84, 72, 70),
        ('scr_bjarmstrong_chi_1995', 'B.J. Armstrong', 'PG', 'armstbj01', '769', '10', 80, 74, 88, 78, 72, 40),
        ('scr_kerr_chi_1995', 'Steve Kerr', 'PG', 'kerrst01', '70', '25', 76, 60, 95, 72, 66, 36),
        ('scr_rharper_chi_1995', 'Ron Harper', 'SG', 'harpero01', '166', '9', 76, 74, 66, 76, 84, 55),
        ('scr_perdue_chi_1995', 'Will Perdue', 'C', 'perduwi01', '781', '32', 74, 76, 40, 54, 74, 82),
        ('scr_longley_chi_1995', 'Luc Longley', 'C', 'longllu01', '26', '13', 73, 74, 52, 60, 74, 74),
    ],
    'GSW2011': [
        ('scr_mellis_gsw_2011', 'Monta Ellis', 'SG', 'ellismo01', '101145', '8', 85, 88, 82, 82, 74, 50),
        ('scr_curry_gsw_2011', 'Stephen Curry', 'PG', 'curryst01', '201939', '30', 85, 78, 94, 85, 70, 52),
        ('scr_dlee_gsw_2011', 'David Lee', 'PF', 'leeda02', '101135', '10', 83, 84, 74, 72, 68, 88),
        ('scr_dwright_gsw_2011', 'Dorell Wright', 'SF', 'wrighdo01', '2748', '1', 79, 72, 85, 70, 76, 64),
        ('scr_rwilliams_gsw_2011', 'Reggie Williams', 'SF', 'willire02', '202130', '55', 74, 70, 84, 62, 66, 56),
        ('scr_biedrins_gsw_2011', 'Andris Biedrins', 'C', 'biedran01', '2740', '15', 73, 72, 25, 50, 80, 84),
        ('scr_udoh_gsw_2011', 'Ekpe Udoh', 'C', 'udohek01', '202327', '20', 72, 64, 40, 50, 84, 68),
        ('scr_radmanovic_gsw_2011', 'Vladimir Radmanovic', 'PF', 'radmavl01', '2209', '77', 72, 62, 82, 62, 68, 64),
    ],
    'LAL2012': [
        ('k12_kobe_lal', 'Kobe Bryant', 'SG', 'bryanko01', '977', '24', 94, 92, 90, 84, 85, 56),
        ('k12_gasol_lal', 'Pau Gasol', 'PF', 'gasolpa01', '2200', '16', 86, 90, 76, 80, 78, 88),
        ('k12_bynum_lal', 'Andrew Bynum', 'C', 'bynuman01', '101115', '17', 79, 86, 40, 46, 82, 86),
        ('k12_sessions_lal', 'Ramon Sessions', 'PG', 'sessira01', '201196', '7', 76, 76, 74, 82, 66, 48),
        ('k12_mwp_lal', 'Metta World Peace', 'SF', 'artesro01', '1897', '15', 76, 70, 70, 64, 88, 62),
        ('k12_mbarnes_lal', 'Matt Barnes', 'SF', 'barnema02', '2440', '9', 75, 74, 74, 66, 78, 70),
        ('k12_fisher_lal', 'Derek Fisher', 'PG', 'fishede01', '965', '2', 72, 62, 78, 72, 74, 40),
        ('k12_blake_lal', 'Steve Blake', 'PG', 'blakest01', '2581', '5', 72, 58, 80, 78, 70, 42),
    ],
    'LAL2013': [
        ('k13_dhoward_lal', 'Dwight Howard', 'C', 'howardw01', '2730', '12', 95, 95, 50, 60, 97, 97),
        ('k13_kobe_lal', 'Kobe Bryant', 'SG', 'bryanko01', '977', '24', 93, 92, 90, 86, 83, 56),
        ('k13_gasol_lal', 'Pau Gasol', 'PF', 'gasolpa01', '2200', '16', 87, 88, 78, 82, 76, 86),
        ('k13_nash_lal', 'Steve Nash', 'PG', 'nashst01', '959', '10', 87, 74, 94, 96, 56, 40),
        ('k13_jamison_lal', 'Antawn Jamison', 'PF', 'jamisan01', '1712', '4', 77, 80, 78, 58, 62, 72),
        ('k13_mwp_lal', 'Metta World Peace', 'SF', 'artesro01', '1897', '15', 76, 72, 74, 62, 86, 62),
        ('k13_blake_lal', 'Steve Blake', 'PG', 'blakest01', '2581', '5', 72, 58, 80, 76, 70, 42),
        ('k13_meeks_lal', 'Jodie Meeks', 'SG', 'meeksjo01', '201975', '20', 72, 66, 84, 58, 66, 40),
        ('k13_eclark_lal', 'Earl Clark', 'PF', 'clarkea01', '201947', '6', 72, 70, 70, 56, 74, 72),
    ],
    'ORL2004': [
        ('scr_tmac_orl_2004', 'Tracy McGrady', 'SG', 'mcgratr01', '1503', '1', 94, 92, 90, 86, 80, 74),
        ('scr_juwan_orl_2004', 'Juwan Howard', 'PF', 'howarju01', '436', '5', 80, 82, 74, 64, 70, 76),
        ('scr_gooden_orl_2004', 'Drew Gooden', 'PF', 'goodedr01', '2400', '0', 78, 82, 60, 52, 72, 82),
        ('scr_giricek_orl_2004', 'Gordan Giricek', 'SF', 'giricgo01', '1921', '7', 76, 68, 86, 62, 66, 52),
        ('scr_lue_orl_2004', 'Tyronn Lue', 'PG', 'luety01', '1731', '10', 75, 66, 82, 78, 70, 40),
        ('scr_dstevenson_orl_2004', 'DeShawn Stevenson', 'SG', 'stevede01', '2052', '2', 74, 74, 66, 62, 76, 56),
        ('scr_strickland_orl_2004', 'Rod Strickland', 'PG', 'stricro02', '393', '31', 73, 70, 64, 84, 62, 46),
        ('scr_bogans_orl_2004', 'Keith Bogans', 'SF', 'boganke01', '2586', '3', 72, 64, 74, 58, 76, 60),
    ],
    'CLE1996': [
        ('scr_tbrandon_cle_1996', 'Terrell Brandon', 'PG', 'brandte01', '210', '1', 87, 82, 88, 88, 78, 50),
        ('scr_phills_cle_1996', 'Bobby Phills', 'SG', 'phillbo01', '184', '14', 81, 76, 82, 72, 86, 54),
        ('scr_cmills_cle_1996', 'Chris Mills', 'SF', 'millsch01', '168', '24', 80, 78, 80, 64, 74, 66),
        ('scr_ferry_cle_1996', 'Danny Ferry', 'PF', 'ferryda01', '198', '35', 78, 66, 84, 64, 62, 60),
        ('scr_majerle_cle_1996', 'Dan Majerle', 'SF', 'majerda01', '105', '9', 78, 68, 82, 66, 80, 60),
        ('scr_thill_cle_1996', 'Tyrone Hill', 'PF', 'hillty01', '238', '32', 77, 78, 46, 46, 74, 84),
        ('scr_cage_cle_1996', 'Michael Cage', 'C', 'cagemi01', '262', '44', 76, 70, 30, 46, 80, 88),
        ('scr_sura_cle_1996', 'Bob Sura', 'SG', 'surabo01', '682', '3', 72, 72, 64, 72, 70, 46),
    ],
}

# New players' eligible positions (existing players already have entries or keep their card position).
POSITIONS = {
    'Anthony Parker': ['SG', 'SF'], 'J.J. Hickson': ['PF', 'C'], 'B.J. Armstrong': ['PG', 'SG'],
    'Steve Kerr': ['PG', 'SG'], 'Ron Harper': ['SG', 'PG', 'SF'], 'Luc Longley': ['C'], 'Will Perdue': ['C', 'PF'],
    'Dorell Wright': ['SF', 'SG', 'PF'], 'Andris Biedrins': ['C'], 'Reggie Williams': ['SF', 'SG'],
    'Ekpe Udoh': ['C', 'PF'], 'Vladimir Radmanovic': ['PF', 'SF'], 'Steve Blake': ['PG', 'SG'],
    'Earl Clark': ['PF', 'SF'], 'Juwan Howard': ['PF', 'C'], 'Gordan Giricek': ['SF', 'SG'],
    'DeShawn Stevenson': ['SG', 'SF'], 'Keith Bogans': ['SF', 'SG'], 'Rod Strickland': ['PG'],
    'Terrell Brandon': ['PG'], 'Bobby Phills': ['SG', 'SF'], 'Chris Mills': ['SF', 'PF'],
    'Danny Ferry': ['PF', 'SF'], 'Michael Cage': ['C', 'PF'], 'Bob Sura': ['SG', 'PG'],
}

# Playing-era photos for players whose NBA.com headshot is a blank silhouette (checked Dec 21, 2026).
PORTRAITS = {
    'Andris Biedrins': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1f/Andris_Biedrins_cropped.jpg/330px-Andris_Biedrins_cropped.jpg',
    'Danny Ferry': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6a/1986_Duke_v_Navy_-_Danny_Ferry_pull_back.jpg/330px-1986_Duke_v_Navy_-_Danny_Ferry_pull_back.jpg',
    'DeShawn Stevenson': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d4/DeShawn_Stevenson_5.jpg/330px-DeShawn_Stevenson_5.jpg',
    'Earl Clark': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/20/Earl_Clark_Orlando_Magic_cropped.jpg/330px-Earl_Clark_Orlando_Magic_cropped.jpg',
    'Juwan Howard': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/87/Juwan_Howard_12-10-2006-crop.jpg/330px-Juwan_Howard_12-10-2006-crop.jpg',
    'Keith Bogans': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f4/Keith_Bogans_cropped.jpg/330px-Keith_Bogans_cropped.jpg',
    'Michael Cage': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/68/Michael_Cage_1982%E2%80%9383.png/330px-Michael_Cage_1982%E2%80%9383.png',
    'Vladimir Radmanovic': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c7/Vladimir_Radmanovic.jpg/330px-Vladimir_Radmanovic.jpg',
}
# Silhouette on NBA.com and no playing-era photo found: initials badge.
SILHOUETTE_IDS = ['769', '166', '26', '781', '2740', '2209', '436', '2052', '2586', '168', '198', '262', '184', '201947']
