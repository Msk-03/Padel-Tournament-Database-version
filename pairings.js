/* Americano schedules. Every player partners every other player once and meets nobody more than twice
   as an opponent. (With 6, 7, 10, 11 … players the number of pairs is odd, so one pair never plays
   together and those two play one match fewer. With 6 players it can't be done without one pair
   meeting three times; that was checked by trying every schedule.)
   The schedules were searched for once and are kept here, so drawing a tournament takes no luck. */
window.Pairings = (() => {
    // players: [step, matches]. Each match is four players (0-9, a-z): the first two against the last two.
    // The other matches follow by moving every player on by one, `step` times, inside groups of `step`
    // players; players beyond the last full group stay where they are. Step 1: all matches are written out, and
    // dots mark the rounds when every court is used.
    const BASE = {
        4: [3, '0123'],
        5: [5, '4013'],
        6: [1, '0213032404250534124514351523'],
        7: [5, '12064502'],
        8: [7, '02143756'],
        9: [1, '123648572047563801583746456072815371806234826170780315248614230567250413'],
        10: [1, '14769283.56970123.85639402.69340518.12549078.31478652.17890346.06721539.80162475.37289504.62917053'],
        11: [1, '03597826.2a350148.25793a46.5a684709.58193472.23614a57.67158a02.71395604.60297a81.80371469.36891250.82490a13.6a704583.1a24'],
        12: [11, '145a8902376b'],
        13: [13, '81c0475a269b'],
        14: [1, '78503d296abc.86314d0a7b9c.67425d1b89ac.0b2d173c59a4.190d284c3ab5.2a1d065c4b93.c82b9d564170.c609ad375281.c71abd483062.9783542cab61.a864350cb972.b675431c9a80.4915207ad863.5a23018bd674.3b041269d785'],
        15: [1, '8c35496ea012.c2340d176b8e.6a134789bdc5.a1578bc02d39.589acd06274e.1d2869ab0345.9c01385e7b24.048a91be5d6c.7abc163e5902.5a7e9046b123.7c9eb2683d4a.37b08d921456.48c1052e.80ae4d5bc379.a2ce159b6d70.25679da3c41e.3678adb4.7d8126acb30e'],
        16: [15, '7ec09ad3b2154f68'],
        17: [17, '034b9d687cefg5a1'],
        18: [1, '9b2e1a7d5f38ch4g.7f134b56de8g9c0h.4a2f35018e6b.7b24ce3d9fgh8a16.9g3b06fh4c15278d.34ad7e290fbg1c8h.3h48091dfg7a6cbe.0e3g685h2dcf.796fag8c1bdh024e.2c05af1ebh379d46.14eg3a8b59df076h.6a5gef4h19bc0d28.cd3f170b5a2h.bdah9e583612cg47.ae7c8f2b39450g6d.49185e0a6g23.7h3e4f0869ac1g25.039a2g1h5cbf674d.780cdg5b9h2a6e1f.7g89ab045deh263c'],
        19: [1, 'eibd583a9hc127f6.fice694bahd238g7.gidf7a5cbhe34908.0ieg8b6dchf45a19.1if09c7edhg56b2a.2ig1ad8feh067c3b.3i02be9gfh178d4c.4i13cfa0gh289e5d.5i24dgb10h39af6e.6i35e0c21h4abg7f.7i46f1d32h5bc08g.8i57g2e43h6cd190.9i6803f54h7de2a1.ai7914g65h8ef3b2.bi8a25076h9fg4c3.ci9b36187hag05d4.diac47298hb016e5.59fg37de04ab8c12.e178g39a26cdbf45.7b01f289cg56.ae3415bcd067.48ef9d236ag0'],
        20: [19, '5begfjhi6a147c08d329'],
        21: [21, 'ik065cdg197h482bj3ef'],
        22: [1, 'fk4c3d2jab9e1507hi8g.8f1l3j7i4hce2d05.ij9h7g13bc5a6dfl.2fac0k78dl341h5g9j6e.7egljf5i2hdk1c490b38.06hj17ifea8d2k95.472b6kci5h3l0g9f1daj.4e3f7j0lcd6b1k89.4bdh5cjl9kag2618.9i305bcf8ahlej2g4k67.8i5d39fhbl120a4g.1b0h3iek4a27fg6j9d85.28jg9ldf0cei361a.di1f7h9c6g8b250e4jak.8c791jeb6i4laf3hgk0d.al01de7cjk3b2i6h.4f8j3e169g2l0ida5kbh.2ebf7kdj45gi6lah083c.bg4i8kefcl236a57.48357deh9bil1gck6f02.ik2a7b68194d5legch0j.9abjel403k56gh7f2c1i.6cdg0fbk37295j418eai.5e967lbi8h243acg.3gbd8lcj0946hk1e5f7a'],
        23: [1, '7hei1ajm028f6bdgck3l.8ifj2bkm139g7cehd04l.9jgk3c0m24ah8dfie15l.akh04d1m35bi9egjf26l.b0i15e2m46cjafhkg37l.c1j26f3m57dkbgi0h48l.d2k37g4m68e0chj1i59l.e3048h5m79f1dik2j6al.f4159i6m8ag2ej03k7bl.g526aj7m9bh3fk1408cl.h637bk8maci4g02519dl.i748c09mbdj5h1362ael.j859d1amcek6i2473bfl.k96ae2bmdf07j3584cgl.0a7bf3cmeg18k4695dhl.1b8cg4dmfh29057a6eil.2c9dh5emgi3a168b7fjl.3daei6fmhj4b279c8gkl.4ebfj7gmik5c38ad9h0l.5fcgk8hmj06d49beai1l.6gdh09imk17e5acfbj2l.i3jkbhcd06128e9a.f0gh4a567d89.17239fabj4k0cide.g1hi5b672834.djefk501agbc.3945h2ijekfg6c78'],
        24: [23, 'l679dhmnbgij0a4f18ek253c'],
        25: [25, '5fh0l1dk26n9ci7gjm34ob8a'],
        26: [1, '0h2dmneg1934lp7a5o6k.mp8bcl1khn27fo5d0346.3j8n1phk4l2eaibc0g9o.1729ahfnil58cm0k4g3bep6d.5m0c7l3hag4e2pfijk89bd6o.an5p3o7ibj9d2g1cfl08.ab072o5n9f3dhiej4k6l8p1m.280abh5cdn1i9m4pgo3e.joam862c1f0ebl3pkn47dg59.3n1dkp056b8hec2mfg7jio9l.01hjkobn8d5e6g4i.480i1haonp69fjck2lbg.jm369e7o04in.apdj0m9h1457no8i6e3cbfgl.cd0n781e9j2bfp4hki6a.jnfmcp7egkdib9182a45.dp8c7h5j1o4mef9iklgn.dhbk3f5agm16el2j9pci.4jdkimhl0b53796fac8o.8m4f9kae6n5g2hdo7p0l3icj.9n8lcf4bmo7k20gieh3a561j.lo6jbpek25387c4d1naf9ghm.7f6chp3gak0915jldm2i4nbe.bi1a670d4o8j23kmnlchgp5f.de1l8f3kbm7n0pgj9a26ho4c.cn398a7g061bjp245keilmdf.372khf6iem5bdl4a1gco.5h498g7den0j2fboip13al6m.0o3l12fk6h8ecgaj5i7m.gh8k6p2n5l9cij7b3mad0feo'],
        27: [1, 'i136degkcl28obaf5pm47h0q.j247efhldm390cbg6pn58i1q.k358fgimen4a1dch7po69j2q.l469ghjnfo5b2edi8p07ak3q.m57ahikog06c3fej9p18bl4q.n68bijl0h17d4gfkap29cm5q.o79cjkm1i28e5hglbp3adn6q.08adkln2j39f6ihmcp4beo7q.19belmo3k4ag7jindp5cf08q.2acfmn04l5bh8kjoep6dg19q.3bdgno15m6ci9lk0fp7eh2aq.4ceho026n7djaml1gp8fi3bq.5dfi0137o8ekbnm2hp9gj4cq.6egj124809flcon3ipahk5dq.7fhk23591agmd0o4jpbil6eq.8gil346a2bhne105kpcjm7fq.9hjm457b3ciof216lpdkn8gq.aikn568c4dj0g327mpelo9hq.bjlo679d5ek1h438npfm0aiq.ckm078ae6fl2i549opgn1bjq.dln189bf7gm3j65a0pho2ckq.emo29acg8hn4k76b1pi03dlq.fn03abdh9io5l87c2pj14emq.go14bceiaj06m98d3pk25fnq.h025cdfjbk17na9e4pl36goq.f1468jmol7ac2dgie035.g257alo1m8bd3ehj9kn0.oadfi479cn136hkm0beg.h368bm025gjln9ce4fik.j58ado247iln1cfhk69b'],
        28: [27, '49gpikdqaeo57hlrfm6c8jbn1203'],
        29: [29, '2gl1aider8sb49fhkoq3n5cp07jm'],
        30: [1, 'cp4ifh5kjl1agq3m0rb729es6odn.9fhtnsipgrlo2c1m0b3q8k6jae5d.4f25ot6c8n9seq7hjram1b0lkpdg.djetfqrn6g9h4mbl0i518o23.0p7oklbnje2h6dis5f8g13qrmt4a.ab9gct2q3kde480nil5orsfm.cdbi3afshq68490jkopler5t1n7g.4k6s1q8p2d5lbm79agit0c3fjnor.3p9iaoke275h1d4gbqcs.4qaj2k035p9c7m8seo1r.8l0efndp1c4r7i2abhjtkgmo695q.lsgn9rc7io2t5a1k6h40epqm8j3b.hlmp50no2r9qaf1e4bgsd7cj386i.3lar8egt1ibj02pqfo4d.7pacbo3h9njk24rlgi6e8t5m.3d2nat0oiq9l18ks4e7fjm6p.go7q2i4s5rbk9a8fhn1t6lce.bcahfioq897e3j5s46mnpt0d.hj0f9p345ncmrt28ik1gdl7s.osjqcn8akf3idh196b2egm0t.apbsch3g1j62kn0qierm7t4l.2o8h7r6kaq45gl9jbt1p0mdfen3c.cqfg07jsald8km2bhr4n61op.hp8rfl6t7j5ian2gdm019k4c.hmakfr8ido9b5g36qsel7n12.fp2lcrdseg4j376mnt5b.lt39jocf78dk0g2sbr56ehnp.jp3thkql2md9cg08inbe6f1s.mshogp578qbdcikt0a6rjfln3e14.dt3r7lhi4o8b5e0s9m1f6a2p.bg2fpskr1lc8473odq5j0hai9t6n.drgh8mijkq4t3n7acl60591o.emco1h3s584pir096qad7kft.9e0k5chsbf67imnqgjpr.9oas2jckqt17bpef35lmdi4h'],
        31: [1, 'ads17e9mgt0b3fjpkoclnuq54ir8.be028fanht1c4gkqlpdmour65js9.cf139gboit2d5hlrmqenpus76k0a.dg24ahcpjt3e6imsnrfoqu087l1b.eh35bidqkt4f7jn0osgpru198m2c.fi46cjerlt5g8ko1p0hqsu2a9n3d.gj57dkfsmt6h9lp2q1ir0u3bao4e.hk68elg0nt7iamq3r2js1u4cbp5f.il79fmh1ot8jbnr4s3k02u5dcq6g.jm8agni2pt9kcos504l13u6edr7h.kn9bhoj3qtaldp0615m24u7fes8i.loacipk4rtbmeq1726n35u8gf09j.mpbdjql5stcnfr2837o46u9hg1ak.nqcekrm60tdogs3948p57uaih2bl.ordflsn71teph04a59q68ubji3cm.psegm0o82tfqi15b6ar79uckj4dn.q0fhn1p93tgrj26c7bs8audlk5eo.r1gio2qa4thsk37d8c09bueml6fp.s2hjp3rb5ti0l48e9d1acufnm7gq.03ikq4sc6tj1m59fae2bdugon8hr.14jlr50d7tk2n6agbf3ceuhpo9is.25kms61e8tl3o7bhcg4dfuiqpaj0.36ln072f9tm4p8cidh5egujrqbk1.47mo183gatn5q9djei6fhuksrcl2.58np294hbto6raekfj7giul0sdm3.69oq3a5ictp7sbflgk8hjum10en4.7apr4b6jdtq80cgmhl9ikun21fo5.8bqs5c7ketr91dhnimajluo32gp6.9cr06d8lftsa2eiojnbkmup43hq7.fklmbghi7cde389as456jopq.8defchijglmno012kpqr.inopmrs0q23416785abc9efg.27896bcdafghns01ejklr345.lqrsp123dijkhmno056749ab'],
        32: [31, 'p2or9beq047csafg3dhnl5ktu68ji1mv']
    };
    const MIN = 4, MAX = 32;
    const matchCount = n => Math.floor(n * (n - 1) / 4);
    const courtsFor = (n, courts) => Math.max(1, Math.min(courts, Math.floor(n / 4)));
    const written = n => (BASE[n][1].includes('.') ? BASE[n][1].split('.') : null);
    // A few sizes take a round or more over the fewest possible: `players:courts`.
    const EXTRA = { '24:5': 1, '25:5': 1, '28:6': 2, '29:6': 1, '32:7': 2 };
    const roundCount = (n, courts) => {
        const c = courtsFor(n, courts), all = written(n);
        return all && c === Math.floor(n / 4) ? all.length : Math.ceil(matchCount(n) / c) + (EXTRA[`${n}:${c}`] || 0);
    };
    const shuffle = list => { for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; };

    // All matches for n players, as four numbers each. Matches of one step come one after the other.
    function matchesFor(n) {
        const [step, text] = BASE[n], seats = [...text.replace(/\./g, '')].map(c => parseInt(c, 36)), still = Math.floor(n / step) * step, out = [];
        for (let k = 0; k < step; k++) for (let i = 0; i < seats.length; i += 4) {
            out.push(seats.slice(i, i + 4).map(p => (p < still && step > 1 ? Math.floor(p / step) * step + (p % step + k) % step : p)));
        }
        return out;
    }

    // Put the matches into the fewest rounds: at most `courts` a round and nobody twice in one. A match
    // that doesn't fit takes the place of the ones in its way, and those look for a place again.
    function intoRounds(matches, courts, total) {
        const rounds = Array.from({ length: total }, () => []), wait = matches.map((m, i) => i), moved = new Map();
        const clash = (a, b) => matches[a].some(p => matches[b].includes(p));
        // Matches written one after the other often fill a whole round as they are.
        for (let r = 0, i = 0; r < total && i + courts <= matches.length; r++, i += courts) {
            const group = wait.slice(i, i + courts);
            if (group.every((a, x) => group.every((b, y) => x === y || !clash(a, b)))) rounds[r] = group;
        }
        const placed = new Set(rounds.flat());
        const queue = shuffle(wait.filter(i => !placed.has(i)));
        for (let turn = 0; queue.length && turn < 60000; turn++) {
            const m = queue.shift();
            let best = -1, cost = Infinity;
            for (let r = 0; r < total; r++) {
                const out = rounds[r].filter(x => clash(x, m)).length, full = !out && rounds[r].length >= courts ? 1 : 0;
                const c = out + full + ((moved.get(m * 1000 + r) || 0) > turn ? 50 : 0) + Math.random() * .9;
                if (c < cost) { cost = c; best = r; }
            }
            let leave = rounds[best].filter(x => clash(x, m));
            if (!leave.length && rounds[best].length >= courts) leave = [rounds[best][Math.floor(Math.random() * rounds[best].length)]];
            rounds[best] = rounds[best].filter(x => !leave.includes(x)).concat(m);
            leave.forEach(x => { moved.set(x * 1000 + best, turn + 8 + Math.floor(Math.random() * 8)); queue.push(x); });
        }
        return queue.length ? null : rounds.filter(r => r.length).map(r => r.map(i => matches[i]));
    }

    // Order the rounds so that games stay level and nobody waits long, whenever the evening ends.
    function inOrder(rounds, n) {
        const left = shuffle([...rounds]), games = Array(n).fill(0), last = Array(n).fill(-1), out = [];
        while (left.length) {
            const least = Math.min(...games);
            let best = 0, top = -Infinity;
            left.forEach((r, i) => {
                const v = r.flat().reduce((t, p) => t + (out.length - last[p]) ** 2 - 6 * (games[p] - least) ** 2, 0) + (r.length < rounds[0].length ? -1e4 : 0) + Math.random();
                if (v > top) { top = v; best = i; }
            });
            const [r] = left.splice(best, 1);
            r.flat().forEach(p => { games[p]++; last[p] = out.length; });
            out.push(shuffle(r));
        }
        return out;
    }

    // Who takes which number: at random, then swapped while that makes the teams closer in skill.
    // Who partners and meets whom how often stays exactly the same.
    function seat(ids, matches, strength) {
        const who = shuffle([...ids]), s = who.map(strength);
        if (s.every(x => x === s[0])) return who;
        const of = who.map((_, p) => matches.filter(m => m.includes(p)));
        const gap = list => list.reduce((t, m) => t + (s[m[0]] + s[m[1]] - s[m[2]] - s[m[3]]) ** 2, 0);
        for (let better = true, t = 0; better && t < 60; t++) {
            better = false;
            for (let a = 0; a < who.length; a++) for (let b = a + 1; b < who.length; b++) {
                if (s[a] === s[b]) continue;
                const both = [...new Set([...of[a], ...of[b]])], was = gap(both);
                [s[a], s[b]] = [s[b], s[a]];
                if (gap(both) < was - 1e-9) { [who[a], who[b]] = [who[b], who[a]]; better = true; } else [s[a], s[b]] = [s[b], s[a]];
            }
        }
        return who;
    }

    // The whole tournament: a list of rounds, each a list of matches [a, b, c, d] (a and b against c and d).
    function draw(ids, courts, strength = () => 0) {
        const n = ids.length, c = courtsFor(n, courts), matches = matchesFor(n), who = seat(ids, matches, strength);
        let rounds = null;
        if (written(n) && c === Math.floor(n / 4)) { let i = 0; rounds = written(n).map(r => matches.slice(i, i += r.length / 4)); }
        for (let total = roundCount(n, c), t = 0; !rounds; t++) { rounds = intoRounds(matches, c, total); if (t % 3 === 2) total++; }
        return inOrder(rounds, n).map(r => r.map(m => m.map(p => who[p])));
    }
    return { draw, matchCount, roundCount, MIN, MAX };
})();
