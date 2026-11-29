-- M1 read-only diagnostic, except explicitly invoked debug teleport helper.
local ticks=0
local function log(s) print('[CV_M1] '..s) end
local function floorName(q)
 if not q then return 'NO_SQUARE' end
 local f=q:getFloor(); if not f then return 'NO_FLOOR' end
 local s=f:getSprite(); if not s then return 'NO_SPRITE' end
 return tostring(s:getName())
end
local function describe(q,playerNum)
 if not q then return 'NO_SQUARE' end
 return 'floor='..floorName(q)..' solid='..tostring(q:TreatAsSolidFloor())..' outside='..tostring(q:isOutside())..' roof='..tostring(q:haveRoofFull())..' room='..tostring(q:isInARoom())..' roomID='..tostring(q:getRoomID())..' light='..tostring(q:getLightLevel(playerNum))..' couldSee='..tostring(q:isCouldSee(playerNum))..' canSee='..tostring(q:isCanSee(playerNum))..' seen='..tostring(q:isSeen(playerNum))
end
function CV_M1_Go(z,covered)
 if type(z)~='number' or z~=math.floor(z) or z < -3 or z > 3 or type(covered)~='boolean' then log('usage CV_M1_Go(integer -3..3, true/false)');return end
 local p=getPlayer(); if not p then return end
 local x,y=13100+16*(z+3),10910+(covered and 20 or 0)
 local q=getCell():getGridSquare(x,y,z)
 if floorName(q)~='floors_exterior_tilesandstone_01_3' then log('target not loaded or floor missing: '..x..','..y..','..z..'; use native debug teleport if needed');return end
 log('requested teleport '..x..','..y..','..z..' covered='..tostring(covered))
 p:teleportTo(x,y,z)
end
Events.OnPlayerUpdate.Add(function(p)
 ticks=ticks+1; if ticks%60~=0 then return end
 local x,y,z=p:getX(),p:getY(),p:getZ(); local ix,iy=math.floor(x),math.floor(y)
 local cell=getCell();local q=p:getCurrentSquare();local n=p:getPlayerNum()
 log('PLAYER xyz='..x..','..y..','..z..' current='..(q and (q:getX()..','..q:getY()..','..q:getZ()) or 'NONE')..' '..describe(q,n))
 local s={}
 for k=-3,4 do s[#s+1]=k..':'..floorName(cell:getGridSquare(ix,iy,k)) end
 log('COLUMN '..ix..','..iy..' '..table.concat(s,' | '))
end)
log('native placement diagnostic installed; no automatic movement or Java hooks')
